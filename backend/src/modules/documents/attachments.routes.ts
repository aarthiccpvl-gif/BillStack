import type { Router } from 'express';
import archiver from 'archiver';
import { officeText } from './office';
import { ValidationError, NotFoundError } from '../../utils/errors';
import { prisma } from '../../db/prisma';
import { extname } from 'node:path';
import { z } from 'zod';
import type { Permission } from '@app/shared';
import { documentIdParamSchema } from '@app/shared';
import { asyncHandler, sendSuccess } from '../../utils/http';
import { parsedParams, validateParams } from '../../middleware/validate';
import { getAuth } from '../../middleware/authenticate';
import { requirePermission } from '../../middleware/authorize';
import { ATTACHMENT_RULES, singleFile, validateUpload } from '../../middleware/upload';
import { env } from '../../config/env';
import { getStorage } from '../../storage/storage.service';
import { scanAttachment } from '../../storage/attachment-virus-scan';
import * as service from './attachments.service';

/**
 * The attachment surface is identical for quotations and invoices, so the four
 * routes are registered from one place. Only the permission names and the
 * document lookup differ.
 */

export interface AttachmentRouteOptions {
  entityType: service.AttachmentEntity;
  readPermission: Permission;
  writePermission: Permission;
  findDocument: (id: bigint) => Promise<{ number: string }>;
}

const idParam = documentIdParamSchema;
const fileParam = idParam.extend({ fileId: z.string().regex(/^\d+$/, 'Not a valid file id') });

export const registerAttachmentRoutes = (
  router: Router,
  { entityType, readPermission, writePermission, findDocument }: AttachmentRouteOptions,
): void => {
  router.get(
    '/:id/attachments',
    requirePermission(readPermission),
    validateParams(idParam),
    asyncHandler(async (_req, res) => {
      const id = BigInt(parsedParams(res, idParam).id);
      await findDocument(id);
      sendSuccess(res, await service.listAttachments(entityType, id));
    }),
  );

  router.get(
    '/:id/attachments.zip',
    requirePermission(readPermission),
    validateParams(idParam),
    asyncHandler(async (_req, res) => {
      const entityId = BigInt(parsedParams(res, idParam).id);
      await findDocument(entityId);
      const files = await prisma.documentFile.findMany({
        where: { entityType, entityId, kind: 'ATTACHMENT' },
        orderBy: { id: 'asc' },
      });
      if (!files.length) throw new NotFoundError('Attachments');
      const archive = archiver('zip', { store: true });
      const used = new Set<string>();
      res.attachment(`${entityType.toLowerCase()}-${entityId}-attachments.zip`);
      res.setHeader('Cache-Control', 'private, no-store');
      archive.on('error', () => res.destroy());
      res.on('close', () => archive.abort());
      archive.pipe(res);
      for (const file of files) {
        if (res.destroyed) break;
        const base = file.fileName.replace(/[\\/:*?"<>|]/g, '_');
        const ext = extname(base);
        let name = base;
        for (let n = 2; used.has(name.toLowerCase()); n++)
          name = base.slice(0, base.length - ext.length) + ' (' + n + ')' + ext;
        used.add(name.toLowerCase());
        archive.append(await getStorage().get(file.storageKey), { name });
      }
      await archive.finalize();
    }),
  );

  router.get(
    '/:id/attachments/:fileId/preview',
    requirePermission(readPermission),
    validateParams(fileParam),
    asyncHandler(async (_req, res) => {
      const params = parsedParams(res, fileParam);
      const file = await service.getAttachment(
        entityType,
        BigInt(params.id),
        BigInt(params.fileId),
      );
      const ext = extname(file.fileName).toLowerCase();
      if (!['.docx', '.xlsx'].includes(ext))
        throw new ValidationError('Expected a Word or Excel file.');
      res.setHeader('Cache-Control', 'private, no-store');
      sendSuccess(res, { text: await officeText(await getStorage().get(file.storageKey), ext) });
    }),
  );

  router.get(
    '/:id/attachments/:fileId',
    requirePermission(readPermission),
    validateParams(fileParam),
    asyncHandler(async (_req, res) => {
      const params = parsedParams(res, fileParam);
      const file = await service.getAttachment(
        entityType,
        BigInt(params.id),
        BigInt(params.fileId),
      );

      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Length', String(file.sizeBytes));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(file.fileName)}"; filename*=UTF-8''${encodeURIComponent(file.fileName).replace(/'/g, '%27')}`,
      );
      res.setHeader('Cache-Control', 'private, no-store');

      const stream = await getStorage().getStream(file.storageKey);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    }),
  );

  router.post(
    '/:id/attachments',
    requirePermission(writePermission),
    validateParams(idParam),
    singleFile('file'),
    asyncHandler(async (req, res) => {
      const auth = getAuth(req);
      const id = BigInt(parsedParams(res, idParam).id);
      const document = await findDocument(id);
      const file = validateUpload(req.file, ATTACHMENT_RULES, env.ATTACHMENT_MAX_MB);
      await scanAttachment(file.buffer);
      if (['.docx', '.xlsx'].includes(file.extension))
        await officeText(file.buffer, file.extension);

      const attachment = await service.addAttachment(entityType, id, document.number, file, {
        id: auth.userId,
        name: auth.name,
      });

      sendSuccess(res, attachment, { status: 201 });
    }),
  );

  router.delete(
    '/:id/attachments/:fileId',
    requirePermission(writePermission),
    validateParams(fileParam),
    asyncHandler(async (_req, res) => {
      const params = parsedParams(res, fileParam);
      const id = BigInt(params.id);
      const document = await findDocument(id);

      await service.removeAttachment(entityType, id, BigInt(params.fileId), document.number);
      sendSuccess(res, { removed: true });
    }),
  );
};
