import { RFI_STATUS } from '@rfi/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { ApiError } from '../../src/api/client.js';
import Button from '../../src/components/ui/Button.jsx';
import ConfirmDialog from '../../src/components/ui/ConfirmDialog.jsx';
import DataTable from '../../src/components/ui/DataTable.jsx';
import ErrorBanner from '../../src/components/ui/ErrorBanner.jsx';
import Field from '../../src/components/ui/Field.jsx';
import { Input, Select, Textarea } from '../../src/components/ui/inputs.jsx';
import Modal from '../../src/components/ui/Modal.jsx';
import Pagination from '../../src/components/ui/Pagination.jsx';
import StatusChip from '../../src/components/ui/StatusChip.jsx';
import { useToast } from '../../src/components/ui/ToastContext.js';
import ToastProvider from '../../src/components/ui/ToastProvider.jsx';

describe('ErrorBanner', () => {
  const error = (code) => new ApiError({ status: 409, code, message: `Message of ${code}` });

  test('shows the message', () => {
    render(<ErrorBanner error={error('OVERLAP')} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Message of OVERLAP');
  });

  test('offers to refresh only for STALE_RFI', () => {
    const onRefresh = vi.fn();
    const { rerender } = render(<ErrorBanner error={error('OVERLAP')} onRefresh={onRefresh} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    rerender(<ErrorBanner error={error('STALE_RFI')} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  test('shows nothing without an error', () => {
    const { container } = render(<ErrorBanner error={null} onRefresh={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Button', () => {
  test('is disabled and busy while loading', () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(onClick).not.toHaveBeenCalled();
  });

  test('does not send a form by accident', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
});

describe('Field', () => {
  test.each([
    ['Input', <Input key="a" />],
    ['Select', <Select key="b" />],
    ['Textarea', <Textarea key="c" />],
  ])('connects label and error with %s', (_name, control) => {
    render(
      <Field label="Reason" error="Too short" hint="Not shown" required>
        {(props) => <control.type {...props} />}
      </Field>,
    );
    const element = screen.getByLabelText(/Reason/);
    expect(element).toHaveAccessibleDescription('Too short');
    expect(element).toHaveAttribute('aria-invalid', 'true');
    expect(element).toHaveAttribute('aria-required', 'true');
    expect(screen.queryByText('Not shown')).not.toBeInTheDocument();
  });

  test('shows the hint without an error', () => {
    render(
      <Field label="Reason" hint="At least 5 letters">
        {(props) => <Input {...props} />}
      </Field>,
    );
    const input = screen.getByLabelText('Reason');
    expect(input).toHaveAccessibleDescription('At least 5 letters');
    expect(input).not.toHaveAttribute('aria-invalid');
  });
});

describe('Modal', () => {
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <Modal
          open={open}
          title="Edit"
          onClose={() => setOpen(false)}
          footer={<button type="button">Save</button>}
        >
          <input aria-label="Name" />
        </Modal>
      </>
    );
  }

  const openDialog = () => {
    render(<Page />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    return { opener, dialog: screen.getByRole('dialog', { name: 'Edit' }) };
  };

  test('takes the focus and gives it back', () => {
    const { opener, dialog } = openDialog();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Name')).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  test('keeps the focus inside with Tab', () => {
    const { dialog } = openDialog();
    const close = within(dialog).getByRole('button', { name: 'Close' });
    const save = within(dialog).getByRole('button', { name: 'Save' });

    save.focus();
    fireEvent.keyDown(save, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(save).toHaveFocus();
  });

  test('closes with its button and the backdrop, not with clicks inside', () => {
    const { dialog } = openDialog();
    fireEvent.mouseDown(dialog);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.mouseDown(dialog.parentElement);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

test('ConfirmDialog asks and waits while loading', () => {
  const props = { open: true, title: 'Delete draft', message: 'Sure?', confirmLabel: 'Delete' };
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const handlers = { onConfirm, onCancel };
  const { rerender } = render(<ConfirmDialog {...props} {...handlers} variant="danger" />);
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect([onConfirm.mock.calls.length, onCancel.mock.calls.length]).toEqual([1, 1]);

  rerender(<ConfirmDialog {...props} {...handlers} loading />);
  expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
});

describe('toasts', () => {
  function Page() {
    const toast = useToast();
    return (
      <>
        <button type="button" onClick={() => toast.success('Saved')}>
          ok
        </button>
        <button type="button" onClick={() => toast.error('Failed')}>
          bad
        </button>
      </>
    );
  }

  const renderPage = () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Page />
      </ToastProvider>,
    );
  };

  afterEach(() => vi.useRealTimers());

  test('appear and go away by themselves', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'ok' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('several stand together and can be dismissed one by one', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'ok' }));
    fireEvent.click(screen.getByRole('button', { name: 'bad' }));
    const alert = screen.getByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Failed')).not.toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });
});

test.each([
  [RFI_STATUS.DRAFT, 'Draft', 'bg-status-draft'],
  [RFI_STATUS.SUBMITTED, 'Submitted', 'bg-status-inspection'],
  [RFI_STATUS.SCHEDULED, 'Scheduled', 'bg-status-inspection'],
  [RFI_STATUS.INSPECTED, 'Inspected', 'bg-status-inspection'],
  [RFI_STATUS.APPROVED, 'Approved', 'bg-status-approved'],
  [RFI_STATUS.PARTLY_APPROVED, 'Partly approved', 'bg-status-approved'],
  [RFI_STATUS.REJECTED, 'Rejected', 'bg-status-rejected'],
])('StatusChip of %s', (status, label, dotClass) => {
  render(<StatusChip status={status} />);
  expect(screen.getByText(label).firstElementChild).toHaveClass(dotClass);
});

describe('DataTable', () => {
  const COLUMNS = [
    { key: 'no', header: 'Number', sortable: true },
    { key: 'length', header: 'Length', align: 'right', render: (row) => `${row.length} m` },
  ];
  const ROWS = [
    { id: 1, no: 'A', length: 500 },
    { id: 2, no: 'B', length: 700 },
  ];
  const renderTable = (props) =>
    render(<DataTable caption="RFIs" columns={COLUMNS} rows={ROWS} {...props} />);

  test('shows rows and rendered cells', () => {
    renderTable();
    expect(screen.getByRole('table', { name: 'RFIs' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '700 m' })).toBeInTheDocument();
  });

  test('sorts by a header, the other way round the second time', () => {
    const onSort = vi.fn();
    const { rerender } = renderTable({ onSort });
    const header = screen.getByRole('button', { name: 'Number' });
    fireEvent.click(header);
    expect(onSort).toHaveBeenLastCalledWith({ column: 'no', order: 'asc' });

    const sort = { column: 'no', order: 'asc' };
    rerender(
      <DataTable caption="RFIs" columns={COLUMNS} rows={ROWS} sort={sort} onSort={onSort} />,
    );
    expect(screen.getByRole('columnheader', { name: 'Number' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Number' }));
    expect(onSort).toHaveBeenLastCalledWith({ column: 'no', order: 'desc' });
    expect(screen.queryByRole('button', { name: 'Length' })).not.toBeInTheDocument();
  });

  test('opens a row with a click or Enter', () => {
    const onRowClick = vi.fn();
    renderTable({ onRowClick });
    const row = screen.getByRole('row', { name: /B/ });
    fireEvent.click(row);
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onRowClick.mock.calls).toEqual([[ROWS[1]], [ROWS[1]]]);
  });

  test('shows the empty state, but not while loading', () => {
    const empty = <p>Nothing here</p>;
    const { rerender } = renderTable({ rows: [], empty });
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    rerender(<DataTable caption="RFIs" columns={COLUMNS} rows={[]} empty={empty} loading />);
    expect(screen.queryByText('Nothing here')).not.toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  const renderPages = (page, total) => {
    const onChange = vi.fn();
    render(<Pagination page={page} pageSize={20} total={total} onChange={onChange} />);
    return onChange;
  };

  test('says what is shown and moves between pages', () => {
    const onChange = renderPages(2, 45);
    expect(screen.getByText('21 to 40 of 45')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onChange.mock.calls).toEqual([[3], [1]]);
  });

  test('stops at both ends', () => {
    renderPages(3, 45);
    expect(screen.getByText('41 to 45 of 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test.each([0, 20])('shows nothing for %i rows', (total) => {
    renderPages(1, total);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
