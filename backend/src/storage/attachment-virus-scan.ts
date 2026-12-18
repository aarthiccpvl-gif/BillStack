import { connect } from 'node:net';
import { ERROR_CODES } from '@app/shared';
import { env } from '../config/env';
import { AppError, ServiceUnavailableError } from '../utils/errors';

const CHUNK_BYTES = 64 * 1024;
const SCAN_TIMEOUT_MS = 30_000;

/** Stream the upload to clamd without writing an unscanned copy to disk. */
export const scanAttachment = async (buffer: Buffer): Promise<void> => {
  if (!env.ATTACHMENT_AV_ENABLED) return;

  await new Promise<void>((resolve, reject) => {
    const socket = connect({ host: env.ATTACHMENT_AV_HOST, port: env.ATTACHMENT_AV_PORT });
    let response = '';
    let settled = false;

    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve();
    };

    socket.setTimeout(SCAN_TIMEOUT_MS);
    socket.on('timeout', () =>
      finish(new ServiceUnavailableError('The malware scanner timed out. The file was not saved.')),
    );
    socket.on('error', () =>
      finish(
        new ServiceUnavailableError('The malware scanner is unavailable. The file was not saved.'),
      ),
    );
    socket.on('data', (chunk: Buffer) => {
      response += chunk.toString('utf8');
      if (!response.includes('\0')) return;

      const result = response.slice(0, response.indexOf('\0')).trim();
      if (/\bFOUND$/i.test(result)) {
        finish(
          new AppError(
            ERROR_CODES.MALWARE_DETECTED,
            422,
            'The file was flagged by malware scanning and was not saved.',
          ),
        );
      } else if (/\bOK$/i.test(result)) {
        finish();
      } else {
        finish(new ServiceUnavailableError('The malware scan failed. The file was not saved.'));
      }
    });
    socket.on('connect', () => {
      socket.write(Buffer.from('zINSTREAM\0'));
      for (let offset = 0; offset < buffer.length; offset += CHUNK_BYTES) {
        const chunk = buffer.subarray(offset, Math.min(offset + CHUNK_BYTES, buffer.length));
        const length = Buffer.allocUnsafe(4);
        length.writeUInt32BE(chunk.length);
        socket.write(length);
        socket.write(chunk);
      }
      const end = Buffer.alloc(4);
      socket.end(end);
    });
  });
};
