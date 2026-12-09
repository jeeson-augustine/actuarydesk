import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import App from '../../App';

jest.setTimeout(120000);

async function renderApp() {
  await act(async () => {
    render(<App />);
  });
  return userEvent.setup();
}

describe('App smoke test', () => {
  it('renders every tab and tool, each calculator showing a result', async () => {
    const user = await renderApp();
    const tools: Record<string, string[]> = {
      Life: ['Survival', 'Insurance & annuity', 'Premium & reserve', 'Joint life', 'Commutation'],
      Interest: ['Rate converter', 'Annuities certain', 'TVM solver', 'Amortization', 'Yield & duration', 'Immunization'],
      Reserving: ['Chain ladder & Mack', 'BF & Cape Cod'],
      Pricing: ['Deductibles & limits', 'Fit losses', 'Credibility', 'VaR & TVaR', 'Aggregate losses', 'Ruin'],
      Pensions: ['Benefit obligations', 'Lump sum vs annuity'],
      Desk: ['Saved', 'Exam prep', 'Formulas', 'Life tables', 'Settings'],
    };
    for (const [tab, list] of Object.entries(tools)) {
      await user.press(screen.getByLabelText(tab));
      for (const t of list) {
        await user.press(screen.getAllByText(t)[0]);
        if (tab !== 'Desk') {
          // Every calculator shows a result card with a Save action (no input error).
          expect(screen.getAllByText('Save').length).toBeGreaterThan(0);
        }
      }
    }
    expect(screen.getByText('Jeeson Augustine')).toBeTruthy();
  });

  it('shows the Mack standard error for Taylor–Ashe', async () => {
    const user = await renderApp();
    await user.press(screen.getByLabelText('Reserving'));
    expect(screen.getAllByText('18,680,856').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2,447,095').length).toBeGreaterThan(0);
  });

  it('saves a calculation and reopens it', async () => {
    const user = await renderApp();
    await user.press(screen.getByText('Insurance & annuity'));
    await user.clear(screen.getByLabelText('Age x'));
    await user.type(screen.getByLabelText('Age x'), '61');
    await user.press(screen.getByText('Save'));
    await screen.findByText('Saved ✓');
    await user.press(screen.getByLabelText('Desk'));
    await user.press(screen.getByText('Saved'));
    const item = await screen.findByLabelText(/Open Whole life age 61/);
    await user.press(item);
    await waitFor(() => expect(screen.getByLabelText('Age x').props.value).toBe('61'));
  });

  it('opens an exam example in its calculator', async () => {
    const user = await renderApp();
    await user.press(screen.getByLabelText('Desk'));
    await user.press(screen.getByText('Exam prep'));
    await user.press(screen.getByText(/Deductible on a Pareto/));
    await user.press(screen.getByText('Show solution'));
    expect(screen.getByText('Answer: 1,250')).toBeTruthy();
    await user.press(screen.getByText('Open in calculator'));
    await waitFor(() => expect(screen.getByLabelText('Deductible d').props.value).toBe('500'));
    expect(screen.getByText('1,250.00')).toBeTruthy();
  });

  it('imports a life table from CSV', async () => {
    const user = await renderApp();
    await user.press(screen.getByLabelText('Desk'));
    await user.press(screen.getByText('Life tables'));
    await user.type(screen.getByLabelText('Table name'), 'Tiny');
    await user.type(screen.getByLabelText('age, q_x (or l_x)'), '60,0.1\n61,0.2\n62,1');
    await user.press(screen.getByText('Import table'));
    await screen.findByText('Added Tiny');
    await user.press(screen.getByLabelText('Life'));
    expect(screen.getAllByText('Tiny').length).toBeGreaterThan(0);
  });
});
