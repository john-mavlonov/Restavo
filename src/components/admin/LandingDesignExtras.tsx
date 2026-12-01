import React, { useRef, useState } from 'react';
import {
  Button,
  Modal,
  Slider,
  Stack,
  Switch,
  TextInput,
  Textarea,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AddCircleBoldDuotoneIcon,
  AltArrowDownBoldDuotoneIcon,
  AltArrowUpBoldDuotoneIcon,
  TrashBinMinimalisticBoldDuotoneIcon,
  UploadMinimalisticBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest } from '../../api';
import { sanitizeSvgMarkup, svgToSafeDataUri } from '../../utils/ruLabels';

export interface PartnerLogoItem {
  id: string;
  name: string;
  height: number;
  is_visible: boolean;
  svg: string;
}

export interface LandingBlockConfig {
  key: string;
  title: string;
  is_visible: boolean;
}

interface LandingPartnersManagerProps {
  partners: PartnerLogoItem[];
  onSaved: () => Promise<void>;
}

export function LandingPartnersManager({ partners, onSaved }: LandingPartnersManagerProps) {
  const [list, setList] = useState<PartnerLogoItem[]>(partners);
  const [saving, setSaving] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newHeight, setNewHeight] = useState<number>(36);
  const [newSvg, setNewSvg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setList(partners);
  }, [partners]);

  async function persist(nextList: PartnerLogoItem[], toastTitle = 'Партнёры обновлены') {
    setList(nextList);
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings/landing_partners', {
        method: 'PUT',
        body: { value: nextList },
      });
      notifications.show({
        title: toastTitle,
        message: 'Бегущая строка SVG-логотипов на лендинге обновлена.',
        color: 'green',
      });
      await onSaved();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSaving(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.svg') && file.type !== 'image/svg+xml') {
      notifications.show({ title: 'Нужен файл SVG', message: 'Пожалуйста, выберите векторный файл в формате .svg', color: 'yellow' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const clean = sanitizeSvgMarkup(text);
      if (!clean) {
        notifications.show({ title: 'Некорректный SVG', message: 'Файл не содержит корректного тега <svg>.', color: 'red' });
        return;
      }
      setNewSvg(clean);
      if (!newName.trim()) {
        setNewName(file.name.replace(/\.svg$/i, '').replace(/[_-]+/g, ' '));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function addPartner() {
    const clean = sanitizeSvgMarkup(newSvg);
    if (!clean) {
      notifications.show({ title: 'Добавьте SVG-код', message: 'Загрузите .svg файл или вставьте корректный <svg>...</svg> код.', color: 'yellow' });
      return;
    }
    const item: PartnerLogoItem = {
      id: `partner_${Date.now()}`,
      name: newName.trim() || 'Новый партнёр',
      height: newHeight,
      is_visible: true,
      svg: clean,
    };
    await persist([...list, item], `Логотип «${item.name}» добавлен`);
    setAddOpen(false);
    setNewName('');
    setNewSvg('');
    setNewHeight(36);
  }

  function move(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[idx], next[target]] = [next[target], next[idx]];
    persist(next, 'Порядок партнёров обновлён');
  }

  function updateHeight(idx: number, height: number) {
    setList((prev) => prev.map((it, i) => (i === idx ? { ...it, height } : it)));
  }

  const previewUri = newSvg ? svgToSafeDataUri(newSvg, 'dark') : '';

  return (
    <Stack gap="lg">
      <div className="restavo-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
            Бегущая строка партнёров (SVG-логотипы)
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
            На лендинге отображаются только векторные SVG-логотипы. Загружайте файлы .svg, настраивайте высоту каждого логотипа и порядок показа.
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="xs" variant="default" loading={saving} onClick={() => persist(list, 'Размеры и порядок сохранены')}>
            Сохранить размеры
          </Button>
          <Button size="xs" leftSection={<AddCircleBoldDuotoneIcon size={15} />} onClick={() => setAddOpen(true)}>
            Добавить SVG-логотип
          </Button>
        </div>
      </div>

      {/* Live Preview Strip */}
      <div className="restavo-surface p-4 space-y-2">
        <div className="text-xs font-bold" style={{ color: 'var(--restavo-muted)' }}>
          Предпросмотр ленты на лендинге (тёмный и светлый фон):
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(['dark', 'light'] as const).map((mode) => (
            <div
              key={mode}
              className="rounded-xl p-4 border flex items-center gap-6 overflow-x-auto"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: mode === 'dark' ? '#0F111A' : '#F8FAFC',
              }}
            >
              {list.filter((p) => p.is_visible).map((p) => {
                const uri = svgToSafeDataUri(p.svg, mode);
                return uri ? (
                  <img
                    key={p.id}
                    src={uri}
                    alt={p.name}
                    style={{ height: `${p.height}px`, width: 'auto' }}
                    className="shrink-0 object-contain opacity-90"
                  />
                ) : null;
              })}
            </div>
          ))}
        </div>
      </div>

      {/* List of SVG Partners */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {list.map((p, idx) => {
          const darkUri = svgToSafeDataUri(p.svg, 'dark');
          return (
            <div
              key={p.id}
              className="restavo-surface p-4 space-y-3"
              style={{ opacity: p.is_visible ? 1 : 0.6 }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>{p.name}</div>
                  <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                    Высота: {p.height} px · Позиция #{idx + 1}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="compact-xs" variant="default" disabled={idx === 0} onClick={() => move(idx, -1)}>
                    <AltArrowUpBoldDuotoneIcon size={14} />
                  </Button>
                  <Button size="compact-xs" variant="default" disabled={idx === list.length - 1} onClick={() => move(idx, 1)}>
                    <AltArrowDownBoldDuotoneIcon size={14} />
                  </Button>
                  <Switch
                    size="xs"
                    checked={p.is_visible}
                    color="brand"
                    onChange={(e) => {
                      const next = list.map((it, i) => (i === idx ? { ...it, is_visible: e.currentTarget.checked } : it));
                      persist(next, e.currentTarget.checked ? 'Логотип показан' : 'Логотип скрыт');
                    }}
                  />
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    color="red"
                    onClick={() => persist(list.filter((_, i) => i !== idx), `Логотип «${p.name}» удалён`)}
                  >
                    <TrashBinMinimalisticBoldDuotoneIcon size={14} />
                  </Button>
                </div>
              </div>

              <div
                className="rounded-xl p-4 flex items-center justify-center border min-h-[76px]"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: '#111420' }}
              >
                {darkUri ? (
                  <img src={darkUri} alt={p.name} style={{ height: `${p.height}px`, width: 'auto', maxWidth: '100%' }} />
                ) : (
                  <span className="text-xs text-red-400">Ошибка SVG</span>
                )}
              </div>

              <div className="px-1">
                <div className="flex justify-between text-[11px] mb-1" style={{ color: 'var(--restavo-muted)' }}>
                  <span>Размер логотипа (высота)</span>
                  <span className="font-mono-num font-semibold">{p.height} px</span>
                </div>
                <Slider
                  min={18}
                  max={80}
                  step={2}
                  value={p.height}
                  onChange={(val) => updateHeight(idx, val)}
                  onChangeEnd={(val) => {
                    const next = list.map((it, i) => (i === idx ? { ...it, height: val } : it));
                    persist(next, `Размер «${p.name}»: ${val}px`);
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Add SVG Partner Modal */}
      <Modal opened={addOpen} onClose={() => setAddOpen(false)} title="Добавить SVG-логотип партнёра" size="lg" centered>
        <Stack gap="md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Название партнёра"
              placeholder="Например: Yami Pizza"
              value={newName}
              onChange={(e) => setNewName(e.currentTarget.value)}
            />
            <div>
              <div className="text-xs font-semibold mb-1.5">Загрузить файл .svg</div>
              <input ref={fileInputRef} type="file" accept=".svg,image/svg+xml" className="hidden" onChange={handleFileUpload} />
              <Button
                fullWidth
                size="sm"
                variant="default"
                leftSection={<UploadMinimalisticBoldDuotoneIcon size={16} />}
                onClick={() => fileInputRef.current?.click()}
              >
                Выбрать .svg файл
              </Button>
            </div>
          </div>

          <Textarea
            label="Или вставьте SVG-код вручную (<svg ...>...</svg>)"
            placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 36">...</svg>'
            minRows={4}
            value={newSvg}
            onChange={(e) => setNewSvg(e.currentTarget.value)}
          />

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Высота логотипа в строке</span>
              <span className="font-mono-num font-bold">{newHeight} px</span>
            </div>
            <Slider min={18} max={80} step={2} value={newHeight} onChange={setNewHeight} />
          </div>

          {previewUri && (
            <div className="rounded-xl p-4 flex items-center justify-center border" style={{ borderColor: 'var(--restavo-border)', backgroundColor: '#111420' }}>
              <img src={previewUri} alt="Предпросмотр" style={{ height: `${newHeight}px`, width: 'auto', maxWidth: '100%' }} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="default" onClick={() => setAddOpen(false)}>Отмена</Button>
            <Button loading={saving} onClick={addPartner}>Добавить в ленту</Button>
          </div>
        </Stack>
      </Modal>
    </Stack>
  );
}

interface LandingBlocksManagerProps {
  blocks: LandingBlockConfig[];
  onSaved: () => Promise<void>;
}

export function LandingBlocksManager({ blocks, onSaved }: LandingBlocksManagerProps) {
  const [list, setList] = useState<LandingBlockConfig[]>(blocks);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setList(blocks);
  }, [blocks]);

  async function persist(next: LandingBlockConfig[], message: string) {
    setList(next);
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings/landing_blocks', {
        method: 'PUT',
        body: { value: next },
      });
      notifications.show({ title: 'Структура лендинга обновлена', message, color: 'green' });
      await onSaved();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSaving(false);
    }
  }

  function moveBlock(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[idx], next[target]] = [next[target], next[idx]];
    persist(next, `Блок «${list[idx].title}» перемещён на позицию #${target + 1}.`);
  }

  function toggleBlock(idx: number, visible: boolean) {
    const next = list.map((b, i) => (i === idx ? { ...b, is_visible: visible } : b));
    persist(next, `Блок «${list[idx].title}» ${visible ? 'включён' : 'скрыт'} на лендинге.`);
  }

  return (
    <Stack gap="md">
      <div className="restavo-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
            Порядок и видимость блоков лендинга
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
            Перемещайте секции вверх и вниз или отключайте ненужные блоки — изменения применяются к главной странице сразу.
          </div>
        </div>
        <div className="text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
          Активно: {list.filter((b) => b.is_visible).length} из {list.length}
        </div>
      </div>

      <div className="restavo-surface divide-y" style={{ borderColor: 'var(--restavo-border)' }}>
        {list.map((block, idx) => (
          <div
            key={block.key}
            className="p-3.5 sm:px-5 flex items-center justify-between gap-3"
            style={{ borderColor: 'var(--restavo-border)', opacity: block.is_visible ? 1 : 0.6 }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-7 h-7 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold border shrink-0"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)', color: 'var(--restavo-primary)' }}
              >
                {idx + 1}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                  {block.title}
                </div>
                <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                  {block.key}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="compact-xs"
                variant="default"
                disabled={saving || idx === 0}
                onClick={() => moveBlock(idx, -1)}
                title="Переместить выше"
              >
                <AltArrowUpBoldDuotoneIcon size={14} />
              </Button>
              <Button
                size="compact-xs"
                variant="default"
                disabled={saving || idx === list.length - 1}
                onClick={() => moveBlock(idx, 1)}
                title="Переместить ниже"
              >
                <AltArrowDownBoldDuotoneIcon size={14} />
              </Button>
              <Switch
                size="xs"
                color="brand"
                disabled={saving}
                checked={block.is_visible}
                onChange={(e) => toggleBlock(idx, e.currentTarget.checked)}
                aria-label={`Показать блок ${block.title}`}
              />
            </div>
          </div>
        ))}
      </div>
    </Stack>
  );
}
