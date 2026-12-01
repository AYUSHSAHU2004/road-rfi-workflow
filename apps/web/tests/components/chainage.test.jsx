import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import ChainageInput from '../../src/components/chainage/ChainageInput.jsx';
import ChainageRangeInput from '../../src/components/chainage/ChainageRangeInput.jsx';

const FORMAT_ERROR = 'Use km+m with 3 metre digits, like 12+030';

/** Keeps the value like a form does and reports every change. */
function Form({ initial = null, onChange }) {
  const [value, setValue] = useState(initial);
  const handleChange = (metres) => {
    setValue(metres);
    onChange(metres);
  };
  return (
    <>
      <ChainageInput label="From" value={value} onChange={handleChange} />
      <button type="button" onClick={() => setValue(5000)}>
        set
      </button>
    </>
  );
}

/** Renders the input and returns helpers. */
function renderInput(initial) {
  const onChange = vi.fn();
  render(<Form initial={initial} onChange={onChange} />);
  const input = screen.getByLabelText('From');
  const type = (text) => fireEvent.change(input, { target: { value: text } });
  return { input, type, onChange, blur: () => fireEvent.blur(input) };
}

describe('ChainageInput', () => {
  test('emits metres for a valid text', () => {
    const { type, onChange } = renderInput();
    type('12+030');
    expect(onChange).toHaveBeenLastCalledWith(12030);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('shows an error and emits null for an invalid text', () => {
    const { input, type, onChange } = renderInput();
    type('12+1000');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('alert')).toHaveTextContent(FORMAT_ERROR);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(FORMAT_ERROR);
  });

  test('the error goes away while typing', () => {
    const { type } = renderInput();
    type('12+0');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    type('12+030');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test.each([
    ['10+050', '10+050', true],
    [' 10+050 ', '10+050', true],
    ['010+050', '10+050', true],
    ['10+5', '10+5', false],
    ['abc', 'abc', false],
    ['', '', true],
    ['   ', '', true],
  ])('after leaving, %j is %j (fine: %s)', (text, shown, isFine) => {
    const { input, type, blur } = renderInput();
    type(text);
    blur();
    expect(input).toHaveValue(shown);
    expect(screen.queryByRole('alert') === null).toBe(isFine);
  });

  test('shows a given value and follows changes from outside', () => {
    const { input, type } = renderInput(12030);
    expect(input).toHaveValue('12+030');
    type('12+0');
    fireEvent.click(screen.getByRole('button', { name: 'set' }));
    expect(input).toHaveValue('5+000');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('keeps what is typed, also when it stands for the same metres', () => {
    const { input, type } = renderInput();
    type('010+050');
    expect(input).toHaveValue('010+050');
  });

  test('shows an error of the form only while the text itself is fine', () => {
    render(
      <ChainageInput label="From" value={null} onChange={() => {}} error="Required" required />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    fireEvent.change(screen.getByLabelText(/From/), { target: { value: 'x' } });
    expect(screen.getByRole('alert')).toHaveTextContent(FORMAT_ERROR);
  });
});

describe('ChainageRangeInput', () => {
  const ORDER_ERROR = 'Must be after the start';

  function RangeForm({ initial, onChange }) {
    const [value, setValue] = useState(initial);
    const handleChange = (next) => {
      setValue(next);
      onChange(next);
    };
    return <ChainageRangeInput value={value} onChange={handleChange} />;
  }

  function renderRange(from = null, to = null) {
    const onChange = vi.fn();
    render(<RangeForm initial={{ from, to }} onChange={onChange} />);
    const type = (label, text) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
    return { onChange, type };
  }

  test('emits both ends and shows the length', () => {
    const { onChange, type } = renderRange();
    expect(screen.getByText('–')).toBeInTheDocument();
    type('From', '10+000');
    type('To', '10+500');
    expect(onChange).toHaveBeenLastCalledWith({ from: 10000, to: 10500 });
    expect(screen.getByText('500 m')).toBeInTheDocument();
  });

  test.each([
    [10500, 10500],
    [10500, 10000],
  ])('%i to %i shows an error and no length', (from, to) => {
    renderRange(from, to);
    expect(screen.getByRole('alert')).toHaveTextContent(ORDER_ERROR);
    expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('–')).toBeInTheDocument();
  });

  test('an incomplete range has no order to check', () => {
    const { onChange, type } = renderRange(10500, null);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    type('To', '10+0');
    expect(onChange).toHaveBeenLastCalledWith({ from: 10500, to: null });
    expect(screen.getByRole('alert')).toHaveTextContent(FORMAT_ERROR);
  });

  test('shows errors of the form at their field', () => {
    render(
      <ChainageRangeInput
        value={{ from: null, to: null }}
        onChange={() => {}}
        errors={{ from: 'Outside the package' }}
      />,
    );
    expect(screen.getByLabelText('From')).toHaveAccessibleDescription('Outside the package');
  });
});
