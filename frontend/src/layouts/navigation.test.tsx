import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildUser, mockApi, renderAt } from '@/test/harness';

/**
 * The mobile navigation drawer.
 *
 * Below the `lg` breakpoint the sidebar is off-canvas, and the menu button is the
 * only way back to it. These tests pin the behaviour rather than the layout —
 * jsdom has no layout engine, so whether the panel is *visible* at 375px is
 * checked in a real browser; whether it opens, navigates and closes is checked
 * here, where it can be regressed.
 */

/** The dashboard links to the same modules, so every query is scoped to the nav. */
const mainNav = () => within(screen.getByRole('navigation', { name: /main navigation/i }));

const openDrawer = async () => {
  const user = buildUser('SUPER_ADMIN');
  mockApi(user);
  renderAt('/');
  await screen.findByRole('heading', { name: /dashboard/i });

  const menu = screen.getByRole('button', { name: /main menu/i });
  await userEvent.click(menu);
  return menu;
};

describe('the mobile navigation drawer', () => {
  it('offers a menu button that reports whether the drawer is open', async () => {
    const user = buildUser('SUPER_ADMIN');
    mockApi(user);
    renderAt('/');
    await screen.findByRole('heading', { name: /dashboard/i });

    const menu = screen.getByRole('button', { name: /main menu/i });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveAttribute('aria-controls', 'main-navigation');

    await userEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens the navigation and lets you reach another module', async () => {
    await openDrawer();

    await userEvent.click(mainNav().getByRole('link', { name: /^invoices$/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: /^invoices$/i })).toBeVisible());
  });

  it('closes once you have arrived, so the drawer is not left over the page', async () => {
    const menu = await openDrawer();
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(mainNav().getByRole('link', { name: /^customers$/i }));

    await waitFor(() => expect(menu).toHaveAttribute('aria-expanded', 'false'));
  });

  it('closes on Escape', async () => {
    const menu = await openDrawer();
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(menu).toHaveAttribute('aria-expanded', 'false'));
  });

  it('closes when the ground behind it is tapped', async () => {
    const menu = await openDrawer();

    const scrim = document.querySelector('.app-scrim');
    expect(scrim).not.toBeNull();
    await userEvent.click(scrim as Element);

    await waitFor(() => expect(menu).toHaveAttribute('aria-expanded', 'false'));
  });

  it('shows a Finance Viewer only their own shorter menu', async () => {
    const user = buildUser('FINANCE_VIEWER');
    mockApi(user);
    renderAt('/');
    await screen.findByRole('heading', { name: /dashboard/i });

    await userEvent.click(screen.getByRole('button', { name: /main menu/i }));

    /* The drawer is the same manifest, so the permission filter still applies. */
    const nav = mainNav();
    expect(nav.queryByRole('link', { name: /users & roles/i })).not.toBeInTheDocument();
    expect(nav.queryByRole('link', { name: /company settings/i })).not.toBeInTheDocument();
    expect(nav.getByRole('link', { name: /^reports$/i })).toBeInTheDocument();
  });
});
