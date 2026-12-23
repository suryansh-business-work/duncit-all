import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { learningRoutes } from '../../../src/routes';
import { portalsAnswer, renderScreen, staffPage, STAY_PENDING } from '../helpers/render';

const ROUTES = (
  <Routes>
    <Route path="/" element={<p>Dashboard</p>} />
    {learningRoutes((element) => <section aria-label="Signed-in page">{element}</section>)}
  </Routes>
);

describe('learningRoutes', () => {
  it("opens a console's training at /learn/:portal, inside the signed-in wrapper", async () => {
    renderScreen(ROUTES, { StaffLearningPortals: portalsAnswer([]), StaffLearnings: STAY_PENDING }, '/learn/crm');

    const page = screen.getByRole('region', { name: 'Signed-in page' });
    expect(page.textContent).toContain('CRM training');
    expect(await screen.findByRole('status', { name: 'Loading videos' })).toBeTruthy();
  });

  it('sends /learn with no console back to the dashboard', () => {
    renderScreen(ROUTES, { StaffLearningPortals: portalsAnswer([]), StaffLearnings: staffPage([]) }, '/learn');

    expect(screen.getByText('Dashboard')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/');
  });
});
