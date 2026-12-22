import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TableRowActions } from '../components/TableRowActions';

describe('TableRowActions', () => {
  it('merender tombol dropdown tanpa menyembunyikannya di desktop dan menjalankan aksi saat dipilih', () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    render(
      <TableRowActions
        label="Aksi siswa Ahmad"
        actions={[
          { label: 'Edit', icon: <span>E</span>, onSelect: onEdit },
          { label: 'Hapus', icon: <span>H</span>, onSelect: onDelete, danger: true },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Aksi siswa Ahmad' });
    expect(trigger).toBeInTheDocument();
    expect(trigger.closest('.sm\\:hidden')).toBeNull();
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const editItem = screen.getByRole('menuitem', { name: 'Edit' });
    const deleteItem = screen.getByRole('menuitem', { name: 'Hapus' });
    expect(editItem).toBeInTheDocument();
    expect(deleteItem).toBeInTheDocument();

    fireEvent.click(editItem);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('mendukung navigasi keyboard ArrowDown, End, Home, dan Escape', () => {
    render(
      <TableRowActions
        label="Aksi baris uji"
        actions={[
          { label: 'Edit', icon: <span>E</span>, onSelect: vi.fn() },
          { label: 'Cetak', icon: <span>C</span>, onSelect: vi.fn() },
          { label: 'Hapus', icon: <span>H</span>, onSelect: vi.fn(), danger: true },
        ]}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Aksi baris uji' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const menu = screen.getByRole('menu');
    const editItem = screen.getByRole('menuitem', { name: 'Edit' });
    const cetakItem = screen.getByRole('menuitem', { name: 'Cetak' });
    const hapusItem = screen.getByRole('menuitem', { name: 'Hapus' });

    expect(editItem).toHaveFocus();

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(cetakItem).toHaveFocus();

    fireEvent.keyDown(menu, { key: 'End' });
    expect(hapusItem).toHaveFocus();

    fireEvent.keyDown(menu, { key: 'Home' });
    expect(editItem).toHaveFocus();

    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });
});
