import React, { useMemo, useState } from 'react';
import {
  Button,
  ColorInput,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  TextInput,
  Textarea,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AddCircleBoldDuotoneIcon,
  GraphDownBoldDuotoneIcon,
  GraphUpBoldDuotoneIcon,
  TagBoldDuotoneIcon,
  TrashBinMinimalisticBoldDuotoneIcon,
  WalletMoneyBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, formatRub } from '../../api';

export interface FinanceCategory {
  id: number;
  kind: 'income' | 'expense';
  name: string;
  color: string;
  is_default: boolean;
}

export interface FinanceEntry {
  id: number;
  entry_type: 'income' | 'expense';
  category_id: number | null;
  category_name: string;
  category_color?: string;
  site_id: number | null;
  site_name?: string | null;
  title: string;
  amount: number;
  is_recurring: boolean;
  entry_date: string;
  notes: string;
  created_at: string;
}

interface FinanceTabProps {
  mrr: number;
  totalRevenue: number;
  categories: FinanceCategory[];
  entries: FinanceEntry[];
  sites: Array<{ id: number; name: string }>;
  onRefresh: () => Promise<void>;
}

export function FinanceTab({ mrr, totalRevenue, categories, entries, sites, onRefresh }: FinanceTabProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  // Add entry modal
  const [entryModal, setEntryModal] = useState<'income' | 'expense' | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [entryForm, setEntryForm] = useState({
    category_id: '',
    site_id: '',
    title: '',
    amount: 1000,
    is_recurring: true,
    entry_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Categories modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatKind, setNewCatKind] = useState<'expense' | 'income'>('expense');
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#7C3AED');
  const [savingCat, setSavingCat] = useState(false);

  const summary = useMemo(() => {
    let manualIncome = 0;
    let recurringIncome = 0;
    let totalExpenses = 0;
    let recurringExpenses = 0;
    for (const e of entries) {
      if (e.entry_type === 'income') {
        manualIncome += e.amount;
        if (e.is_recurring) recurringIncome += e.amount;
      } else {
        totalExpenses += e.amount;
        if (e.is_recurring) recurringExpenses += e.amount;
      }
    }
    const netMonthly = mrr + recurringIncome - recurringExpenses;
    const totalNet = totalRevenue + manualIncome - totalExpenses;
    return { manualIncome, recurringIncome, totalExpenses, recurringExpenses, netMonthly, totalNet };
  }, [entries, mrr, totalRevenue]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (typeFilter !== 'all' && e.entry_type !== typeFilter) return false;
      if (catFilter !== 'all' && e.category_name !== catFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${e.title} ${e.category_name} ${e.site_name || ''} ${e.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, typeFilter, catFilter, search]);

  const modalCategories = useMemo(
    () => categories.filter((c) => c.kind === (entryModal || 'expense')),
    [categories, entryModal]
  );

  function openNewEntry(kind: 'income' | 'expense') {
    const firstCat = categories.find((c) => c.kind === kind);
    setEntryModal(kind);
    setEntryForm({
      category_id: firstCat ? String(firstCat.id) : '',
      site_id: '',
      title: '',
      amount: kind === 'income' ? 15000 : 1200,
      is_recurring: kind === 'expense',
      entry_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
  }

  async function saveEntry() {
    if (!entryModal || !entryForm.title.trim() || !entryForm.amount) {
      notifications.show({ title: 'Проверьте поля', message: 'Укажите название операции и сумму.', color: 'yellow' });
      return;
    }
    setSavingEntry(true);
    try {
      const cat = categories.find((c) => String(c.id) === entryForm.category_id);
      await apiRequest('/api/admin/finance/entries', {
        method: 'POST',
        body: {
          entry_type: entryModal,
          category_id: cat ? cat.id : null,
          category_name: cat ? cat.name : 'Прочее',
          site_id: entryForm.site_id ? Number(entryForm.site_id) : null,
          title: entryForm.title.trim(),
          amount: Number(entryForm.amount),
          is_recurring: entryForm.is_recurring,
          entry_date: entryForm.entry_date,
          notes: entryForm.notes.trim(),
        },
      });
      notifications.show({
        title: entryModal === 'income' ? 'Доход добавлен' : 'Расход добавлен',
        message: `${entryForm.title.trim()} — ${formatRub(Number(entryForm.amount))}`,
        color: entryModal === 'income' ? 'green' : 'blue',
      });
      setEntryModal(null);
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSavingEntry(false);
    }
  }

  async function deleteEntry(entry: FinanceEntry) {
    setBusyId(entry.id);
    try {
      await apiRequest(`/api/admin/finance/entries/${entry.id}`, { method: 'DELETE' });
      notifications.show({ title: 'Операция удалена', message: entry.title, color: 'gray' });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка удаления', message: err.message, color: 'red' });
    } finally {
      setBusyId(null);
    }
  }

  async function addCategory() {
    if (!newCatName.trim()) {
      notifications.show({ title: 'Укажите название категории', message: 'Название не может быть пустым.', color: 'yellow' });
      return;
    }
    setSavingCat(true);
    try {
      await apiRequest('/api/admin/finance/categories', {
        method: 'POST',
        body: { kind: newCatKind, name: newCatName.trim(), color: newCatColor },
      });
      notifications.show({ title: 'Категория создана', message: `«${newCatName.trim()}» добавлена.`, color: 'green' });
      setNewCatName('');
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка создания категории', message: err.message, color: 'red' });
    } finally {
      setSavingCat(false);
    }
  }

  async function deleteCategory(cat: FinanceCategory) {
    try {
      await apiRequest(`/api/admin/finance/categories/${cat.id}`, { method: 'DELETE' });
      notifications.show({ title: 'Категория удалена', message: cat.name, color: 'gray' });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка удаления', message: err.message, color: 'red' });
    }
  }

  return (
    <Stack gap="lg">
      {/* Financial KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="restavo-surface p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Доходы (подписки + прочие)</span>
            <GraphUpBoldDuotoneIcon size={18} color="#16A34A" />
          </div>
          <div className="font-mono-num text-2xl font-extrabold mt-1.5" style={{ color: '#16A34A' }}>
            {formatRub(totalRevenue + summary.manualIncome)}
          </div>
          <div className="text-[11px] mt-1 font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
            MRR: {formatRub(mrr)} · Прочие: {formatRub(summary.manualIncome)}
          </div>
        </div>

        <div className="restavo-surface p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Расходы (всего)</span>
            <GraphDownBoldDuotoneIcon size={18} color="#DC2626" />
          </div>
          <div className="font-mono-num text-2xl font-extrabold mt-1.5" style={{ color: '#DC2626' }}>
            {formatRub(summary.totalExpenses)}
          </div>
          <div className="text-[11px] mt-1 font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
            Ежемесячные: {formatRub(summary.recurringExpenses)}/мес
          </div>
        </div>

        <div className="restavo-surface p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Чистая прибыль / мес</span>
            <WalletMoneyBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
          </div>
          <div
            className="font-mono-num text-2xl font-extrabold mt-1.5"
            style={{ color: summary.netMonthly >= 0 ? 'var(--restavo-heading)' : '#DC2626' }}
          >
            {formatRub(summary.netMonthly)}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>
            MRR + рег. доходы − рег. расходы
          </div>
        </div>

        <div className="restavo-surface p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Итоговый баланс P&amp;L</span>
            <TagBoldDuotoneIcon size={18} color="var(--restavo-accent)" />
          </div>
          <div
            className="font-mono-num text-2xl font-extrabold mt-1.5"
            style={{ color: summary.totalNet >= 0 ? 'var(--restavo-primary)' : '#DC2626' }}
          >
            {formatRub(summary.totalNet)}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>
            Категорий учёта: {categories.length}
          </div>
        </div>
      </div>

      {/* Optimized Full-Width Controls & Actions Surface */}
      <div className="restavo-surface p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
              Журнал финансовых операций ({filteredEntries.length})
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
              Фильтруйте поступления и расходы по категориям или добавляйте новые статьи учёта.
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <Button
              size="xs"
              variant="default"
              leftSection={<TagBoldDuotoneIcon size={15} />}
              onClick={() => setCatModalOpen(true)}
            >
              Категории ({categories.length})
            </Button>
            <Button
              size="xs"
              color="teal"
              leftSection={<AddCircleBoldDuotoneIcon size={15} />}
              onClick={() => openNewEntry('income')}
            >
              Добавить доход
            </Button>
            <Button
              size="xs"
              color="red"
              variant="light"
              leftSection={<AddCircleBoldDuotoneIcon size={15} />}
              onClick={() => openNewEntry('expense')}
            >
              Добавить расход
            </Button>
          </div>
        </div>

        <div
          className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5 pt-3 border-t"
          style={{ borderColor: 'var(--restavo-border)' }}
        >
          <SegmentedControl
            size="xs"
            className="shrink-0"
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as any)}
            data={[
              { label: 'Все операции', value: 'all' },
              { label: 'Доходы', value: 'income' },
              { label: 'Расходы', value: 'expense' },
            ]}
          />
          <Select
            size="xs"
            className="w-full md:w-[210px] shrink-0"
            value={catFilter}
            onChange={(v) => setCatFilter(v || 'all')}
            data={[
              { value: 'all', label: 'Все категории' },
              ...Array.from(new Set(categories.map((c) => c.name))).map((name) => ({ value: name, label: name })),
            ]}
          />
          <TextInput
            size="xs"
            className="flex-1 min-w-0"
            placeholder="Поиск по описанию, категории или сайту..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Entries List (Mobile cards + Desktop table) */}
      <div className="restavo-surface p-4 sm:p-5">
        {filteredEntries.length === 0 ? (
          <div className="text-center py-10 text-sm" style={{ color: 'var(--restavo-muted)' }}>
            Операции по заданным фильтрам не найдены. Добавьте доход или расход кнопками выше.
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {filteredEntries.map((e) => {
                const isInc = e.entry_type === 'income';
                return (
                  <div
                    key={e.id}
                    className="p-3.5 rounded-xl border space-y-2"
                    style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                          {e.title}
                        </div>
                        <div className="text-xs mt-0.5 flex flex-wrap items-center gap-2" style={{ color: 'var(--restavo-muted)' }}>
                          <span>{e.category_name}</span>
                          <span>·</span>
                          <span className="font-mono-num">{e.entry_date}</span>
                        </div>
                      </div>
                      <div className="font-mono-num text-sm font-extrabold shrink-0" style={{ color: isInc ? '#16A34A' : '#DC2626' }}>
                        {isInc ? '+' : '−'}
                        {formatRub(e.amount)}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1.5 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                      <span style={{ color: 'var(--restavo-muted)' }}>
                        {e.site_name || 'Общеплатформенный'} · {e.is_recurring ? 'Ежемесячный' : 'Разовый'}
                      </span>
                      <Button
                        size="compact-xs"
                        variant="subtle"
                        color="red"
                        loading={busyId === e.id}
                        onClick={() => deleteEntry(e)}
                      >
                        Удалить
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b text-xs uppercase tracking-wider" style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}>
                    <th className="py-2.5 px-3">Дата</th>
                    <th className="py-2.5 px-3">Тип</th>
                    <th className="py-2.5 px-3">Категория</th>
                    <th className="py-2.5 px-3">Описание и проект</th>
                    <th className="py-2.5 px-3">Периодичность</th>
                    <th className="py-2.5 px-3 text-right">Сумма</th>
                    <th className="py-2.5 px-3 text-right">Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((e) => {
                    const isInc = e.entry_type === 'income';
                    return (
                      <tr key={e.id} className="border-b last:border-0" style={{ borderColor: 'var(--restavo-border)' }}>
                        <td className="py-3 px-3 font-mono-num text-xs whitespace-nowrap">{e.entry_date}</td>
                        <td className="py-3 px-3">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold"
                            style={{
                              backgroundColor: isInc ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)',
                              color: isInc ? '#16A34A' : '#DC2626',
                            }}
                          >
                            {isInc ? 'Доход' : 'Расход'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: e.category_color || (isInc ? '#16A34A' : '#64748B') }}
                            />
                            {e.category_name}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-sm" style={{ color: 'var(--restavo-heading)' }}>{e.title}</div>
                          <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>
                            {e.site_name ? `Проект: ${e.site_name}` : 'Общеплатформенный учёт'}
                            {e.notes ? ` · ${e.notes}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs" style={{ color: 'var(--restavo-muted)' }}>
                          {e.is_recurring ? 'Ежемесячный' : 'Разовый'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-bold whitespace-nowrap" style={{ color: isInc ? '#16A34A' : '#DC2626' }}>
                          {isInc ? '+' : '−'}
                          {formatRub(e.amount)}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <Button
                            size="compact-xs"
                            variant="subtle"
                            color="red"
                            loading={busyId === e.id}
                            leftSection={<TrashBinMinimalisticBoldDuotoneIcon size={13} />}
                            onClick={() => deleteEntry(e)}
                          >
                            Удалить
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Add Income / Expense Modal */}
      <Modal
        opened={Boolean(entryModal)}
        onClose={() => setEntryModal(null)}
        title={entryModal === 'income' ? 'Новый доход' : 'Новый расход'}
        size="md"
        centered
      >
        <Stack gap="md">
          <Select
            label="Категория"
            value={entryForm.category_id}
            onChange={(v) => setEntryForm((f) => ({ ...f, category_id: v || '' }))}
            data={modalCategories.map((c) => ({ value: String(c.id), label: c.name }))}
          />
          <TextInput
            label="Название операции"
            placeholder={entryModal === 'income' ? 'Например: Разовая интеграция iiko' : 'Например: VPS Selectel для клиента'}
            required
            value={entryForm.title}
            onChange={(e) => setEntryForm((f) => ({ ...f, title: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NumberInput
              label="Сумма (₽)"
              min={1}
              required
              value={entryForm.amount}
              onChange={(v) => setEntryForm((f) => ({ ...f, amount: Number(v) || 0 }))}
            />
            <TextInput
              label="Дата операции"
              type="date"
              value={entryForm.entry_date}
              onChange={(e) => setEntryForm((f) => ({ ...f, entry_date: e.target.value }))}
            />
          </div>
          <Select
            label="Привязка к проекту (необязательно)"
            clearable
            placeholder="Общеплатформенная статья"
            value={entryForm.site_id || null}
            onChange={(v) => setEntryForm((f) => ({ ...f, site_id: v || '' }))}
            data={sites.map((s) => ({ value: String(s.id), label: s.name }))}
          />
          <Switch
            label="Ежемесячная регулярная операция (учитывается в ежемесячном P&L)"
            checked={entryForm.is_recurring}
            onChange={(e) => setEntryForm((f) => ({ ...f, is_recurring: e.target.checked }))}
            color="brand"
          />
          <Textarea
            label="Комментарий"
            autosize
            minRows={4}
            maxRows={10}
            value={entryForm.notes}
            onChange={(e) => setEntryForm((f) => ({ ...f, notes: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="default" onClick={() => setEntryModal(null)}>Отмена</Button>
            <Button loading={savingEntry} color={entryModal === 'income' ? 'teal' : 'brand'} onClick={saveEntry}>
              {entryModal === 'income' ? 'Сохранить доход' : 'Сохранить расход'}
            </Button>
          </div>
        </Stack>
      </Modal>

      {/* Categories Management Modal */}
      <Modal
        opened={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Категории доходов и расходов"
        size="lg"
        centered
      >
        <Stack gap="md">
          <div className="p-3.5 rounded-xl border space-y-3" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}>
            <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
              Добавить свою категорию
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <Select
                  size="xs"
                  label="Тип"
                  value={newCatKind}
                  onChange={(v) => v && setNewCatKind(v as any)}
                  data={[
                    { value: 'expense', label: 'Расход' },
                    { value: 'income', label: 'Доход' },
                  ]}
                />
              </div>
              <div className="sm:col-span-5">
                <TextInput
                  size="xs"
                  label="Название"
                  placeholder="Например: Реклама / Таргет"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <ColorInput size="xs" label="Цвет" format="hex" value={newCatColor} onChange={setNewCatColor} />
              </div>
              <div className="sm:col-span-2">
                <Button size="xs" fullWidth loading={savingCat} onClick={addCategory}>
                  Создать
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['income', 'expense'] as const).map((kind) => (
              <div key={kind} className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: kind === 'income' ? '#16A34A' : '#DC2626' }}>
                  {kind === 'income' ? 'Категории доходов' : 'Категории расходов'}
                </div>
                <div className="space-y-1.5">
                  {categories
                    .filter((c) => c.kind === kind)
                    .map((cat) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                        style={{ borderColor: 'var(--restavo-border)' }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          <span className="font-medium truncate">{cat.name}</span>
                        </div>
                        <Button
                          size="compact-xs"
                          variant="subtle"
                          color="red"
                          onClick={() => deleteCategory(cat)}
                        >
                          Удалить
                        </Button>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </Stack>
      </Modal>
    </Stack>
  );
}
