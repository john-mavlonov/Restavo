import React, { useMemo, useState } from 'react';
import {
  Button,
  SegmentedControl,
  Select,
  Stack,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AltArrowDownBoldDuotoneIcon,
  AltArrowUpBoldDuotoneIcon,
  BugBoldDuotoneIcon,
  CopyBoldDuotoneIcon,
  RefreshBoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  TrashBinMinimalisticBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, formatRuDate } from '../../api';
import { translateAuditAction, translateLogLevel, translateLogSource } from '../../utils/ruLabels';

export interface UnifiedLogEntry {
  uid: string;
  kind: 'error' | 'audit';
  id: number;
  level: 'error' | 'warn' | 'info' | string;
  source: string;
  title: string;
  method: string;
  path: string;
  status_code: number;
  actor_email: string;
  ip_address: string;
  entity_type: string;
  entity_id: string;
  stack_trace: string;
  context: Record<string, any>;
  created_at: string;
}

interface SiteAuditTabProps {
  unifiedLogs: UnifiedLogEntry[];
  onRefresh: () => Promise<void>;
}

export function SiteAuditTab({
  unifiedLogs,
  onRefresh,
}: SiteAuditTabProps) {
  const [logFilter, setLogFilter] = useState<'all' | 'errors' | 'audit'>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [logSearch, setLogSearch] = useState('');
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [busyLog, setBusyLog] = useState(false);

  async function triggerTestError() {
    setBusyLog(true);
    try {
      await apiRequest('/api/admin/error-logs/test', { method: 'POST' });
      notifications.show({ title: 'Тестовое событие записано', message: 'Появилось в едином журнале ниже.', color: 'blue' });
      await onRefresh();
    } finally {
      setBusyLog(false);
    }
  }

  async function clearErrorLogs() {
    setBusyLog(true);
    try {
      await apiRequest('/api/admin/error-logs', { method: 'DELETE' });
      notifications.show({ title: 'Журнал ошибок очищен', message: 'Записи об ошибках удалены.', color: 'gray' });
      await onRefresh();
    } finally {
      setBusyLog(false);
    }
  }

  const filteredLogs = useMemo(() => {
    return unifiedLogs.filter((entry) => {
      if (logFilter === 'errors' && entry.kind !== 'error') return false;
      if (logFilter === 'audit' && entry.kind !== 'audit') return false;
      if (sourceFilter !== 'all' && entry.source !== sourceFilter) return false;
      if (logSearch.trim()) {
        const q = logSearch.trim().toLowerCase();
        const hay = `${entry.title} ${translateAuditAction(entry.title)} ${entry.path} ${entry.actor_email} ${JSON.stringify(entry.context || {})}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedLogs, logFilter, sourceFilter, logSearch]);

  const logStats = useMemo(() => {
    const errors = unifiedLogs.filter((l) => l.kind === 'error' && l.level === 'error').length;
    const warnings = unifiedLogs.filter((l) => l.kind === 'error' && l.level === 'warn').length;
    const audits = unifiedLogs.filter((l) => l.kind === 'audit').length;
    return { errors, warnings, audits, total: unifiedLogs.length };
  }, [unifiedLogs]);

  function copyLogJson(entry: UnifiedLogEntry) {
    const payload = JSON.stringify(
      {
        timestamp: entry.created_at,
        kind: entry.kind,
        level: entry.level,
        source: entry.source,
        message: entry.kind === 'audit' ? translateAuditAction(entry.title) : entry.title,
        method: entry.method,
        path: entry.path,
        statusCode: entry.status_code,
        actor: entry.actor_email,
        ip: entry.ip_address,
        context: entry.context,
        stackTrace: entry.stack_trace,
      },
      null,
      2
    );
    navigator.clipboard?.writeText(payload).then(() => {
      notifications.show({ title: 'Скопировано', message: 'Полные детали события скопированы в буфер обмена.', color: 'green' });
    });
  }

  return (
    <Stack gap="lg">
      {/* Audit KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Всего событий</div>
          <div className="font-mono-num text-2xl font-extrabold mt-1" style={{ color: 'var(--restavo-heading)' }}>
            {logStats.total}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>API, сайт и аудит</div>
        </div>
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Ошибки</div>
          <div className="font-mono-num text-2xl font-extrabold mt-1" style={{ color: logStats.errors > 0 ? '#DC2626' : '#16A34A' }}>
            {logStats.errors}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>Критические сбои</div>
        </div>
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Предупреждения</div>
          <div className="font-mono-num text-2xl font-extrabold mt-1" style={{ color: logStats.warnings > 0 ? '#D97706' : 'var(--restavo-heading)' }}>
            {logStats.warnings}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>4xx и системные сигналы</div>
        </div>
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Аудит действий</div>
          <div className="font-mono-num text-2xl font-extrabold mt-1" style={{ color: 'var(--restavo-primary)' }}>
            {logStats.audits}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>Изменения администраторов</div>
        </div>
      </div>

      {/* Unified Chronological Log Viewer (API + Site + Integrations + Audit) */}
      <div className="restavo-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
              <ShieldCheckBoldDuotoneIcon size={20} color="var(--restavo-primary)" />
              <span>Единый журнал аудита и ошибок (API + Сайт)</span>
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
              Объединённая хронология всех событий: действия администраторов, ошибки API, клиентские сбои и проверки интеграций.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="xs"
              variant="default"
              loading={busyLog}
              leftSection={<BugBoldDuotoneIcon size={14} />}
              onClick={triggerTestError}
            >
              Тестовая ошибка
            </Button>
            <Button
              size="xs"
              variant="default"
              leftSection={<RefreshBoldDuotoneIcon size={14} />}
              onClick={() => onRefresh()}
            >
              Обновить
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color="red"
              loading={busyLog}
              leftSection={<TrashBinMinimalisticBoldDuotoneIcon size={14} />}
              onClick={clearErrorLogs}
            >
              Очистить ошибки
            </Button>
          </div>
        </div>

        {/* Full-width Balanced Filter Toolbar (no dead space) */}
        <div
          className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5 p-3 rounded-xl border"
          style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
        >
          <SegmentedControl
            size="xs"
            className="shrink-0"
            value={logFilter}
            onChange={(v) => setLogFilter(v as any)}
            data={[
              { label: `Все (${logStats.total})`, value: 'all' },
              { label: `Ошибки (${logStats.errors + logStats.warnings})`, value: 'errors' },
              { label: `Аудит (${logStats.audits})`, value: 'audit' },
            ]}
          />
          <Select
            size="xs"
            className="w-full md:w-[190px] shrink-0"
            value={sourceFilter}
            onChange={(v) => setSourceFilter(v || 'all')}
            data={[
              { value: 'all', label: 'Все источники' },
              { value: 'audit', label: 'Аудит действий' },
              { value: 'backend', label: 'Сервер (API)' },
              { value: 'frontend', label: 'Интерфейс сайта' },
              { value: 'payment', label: 'Платежи' },
              { value: 'auth', label: 'Авторизация' },
              { value: 'integration', label: 'Интеграции' },
              { value: 'instance', label: 'Сервер клиента' },
            ]}
          />
          <TextInput
            size="xs"
            className="flex-1 min-w-0"
            placeholder="Поиск по тексту, пути, IP или email..."
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
          />
        </div>

        {/* Unified Expandable Rows */}
        {filteredLogs.length === 0 ? (
          <div className="text-center py-10 text-sm" style={{ color: 'var(--restavo-muted)' }}>
            События по выбранным фильтрам отсутствуют.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredLogs.map((entry) => {
              const isOpen = expandedUid === entry.uid;
              const isErr = entry.kind === 'error' && entry.level === 'error';
              const isWarn = entry.kind === 'error' && entry.level === 'warn';
              const displayTitle = entry.kind === 'audit' ? translateAuditAction(entry.title) : entry.title;
              const levelColor = isErr ? '#DC2626' : isWarn ? '#D97706' : '#0284C7';
              const levelBg = isErr
                ? 'rgba(220,38,38,0.12)'
                : isWarn
                ? 'rgba(217,119,6,0.12)'
                : 'rgba(2,132,199,0.12)';

              return (
                <div
                  key={entry.uid}
                  className="rounded-xl border overflow-hidden transition-colors"
                  style={{
                    borderColor: isOpen ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                    backgroundColor: 'var(--restavo-card-bg)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedUid(isOpen ? null : entry.uid)}
                    className="w-full text-left px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-transparent border-0 cursor-pointer"
                  >
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap"
                        style={{ backgroundColor: levelBg, color: levelColor }}
                      >
                        {entry.kind === 'audit' ? 'Аудит' : translateLogLevel(entry.level)}
                      </span>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-md border shrink-0 whitespace-nowrap"
                        style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}
                      >
                        {translateLogSource(entry.source)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold truncate" style={{ color: 'var(--restavo-heading)' }}>
                          {displayTitle}
                        </div>
                        <div className="text-[11px] truncate font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                          {entry.method && entry.method !== 'AUDIT' ? `${entry.method} ` : ''}
                          {entry.path || entry.entity_type}
                          {entry.status_code > 0 && entry.kind === 'error' ? ` · HTTP ${entry.status_code}` : ''}
                          {entry.actor_email ? ` · ${entry.actor_email}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                        {formatRuDate(entry.created_at)}
                      </span>
                      {isOpen ? (
                        <AltArrowUpBoldDuotoneIcon size={16} color="var(--restavo-muted)" />
                      ) : (
                        <AltArrowDownBoldDuotoneIcon size={16} color="var(--restavo-muted)" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      className="px-4 py-3.5 border-t space-y-3 text-xs"
                      style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ color: 'var(--restavo-muted)' }}>
                          <span>
                            ID события: <strong className="font-mono-num" style={{ color: 'var(--restavo-body)' }}>{entry.uid}</strong>
                          </span>
                          <span>
                            Инициатор: <strong style={{ color: 'var(--restavo-body)' }}>{entry.actor_email}</strong>
                          </span>
                          {entry.ip_address && (
                            <span>
                              IP: <strong className="font-mono-num" style={{ color: 'var(--restavo-body)' }}>{entry.ip_address}</strong>
                            </span>
                          )}
                        </div>
                        <Button
                          size="compact-xs"
                          variant="default"
                          leftSection={<CopyBoldDuotoneIcon size={13} />}
                          onClick={() => copyLogJson(entry)}
                        >
                          Копировать JSON
                        </Button>
                      </div>

                      <div>
                        <div className="font-bold mb-1" style={{ color: 'var(--restavo-heading)' }}>
                          Полный текст события:
                        </div>
                        <div className="p-2.5 rounded-lg border font-mono-num break-words" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)' }}>
                          {displayTitle}
                          {entry.kind === 'audit' && ` (${entry.title})`}
                        </div>
                      </div>

                      {entry.context && Object.keys(entry.context).length > 0 && (
                        <div>
                          <div className="font-bold mb-1" style={{ color: 'var(--restavo-heading)' }}>
                            Контекст и параметры:
                          </div>
                          <pre
                            className="p-3 rounded-lg border overflow-x-auto text-[11px] leading-relaxed m-0"
                            style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)', color: 'var(--restavo-body)' }}
                          >
                            {JSON.stringify(entry.context, null, 2)}
                          </pre>
                        </div>
                      )}

                      {entry.stack_trace && (
                        <div>
                          <div className="font-bold mb-1" style={{ color: '#DC2626' }}>
                            Стек вызовов (Stack Trace):
                          </div>
                          <pre
                            className="p-3 rounded-lg border overflow-x-auto text-[11px] leading-relaxed m-0"
                            style={{ borderColor: 'rgba(220,38,38,0.3)', backgroundColor: 'var(--restavo-card-bg)', color: 'var(--restavo-body)' }}
                          >
                            {entry.stack_trace}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Stack>
  );
}
