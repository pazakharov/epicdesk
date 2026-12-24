const dateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const shortDateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return dateFormatter.format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return dateTimeFormatter.format(date);
}

export function formatIsoDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value || '-';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return shortDateFormatter.format(date);
}

export function formatDateRange(start: string, end: string): string {
  return `${formatIsoDate(start)} - ${formatIsoDate(end)}`;
}

export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function countLabel(count: number, one: string, few: string, many: string): string {
  return `${count} ${plural(count, one, few, many)}`;
}

export function storyPointsLabel(value: number | null | undefined): string {
  return value == null ? 'Без оценки' : `SP: ${value}`;
}

export function sprintStatusLabel(status: string): string {
  switch (status) {
    case 'planned':
      return 'Запланирован';
    case 'active':
      return 'Активен';
    case 'completed':
      return 'Завершён';
    default:
      return status;
  }
}

export function invitationStatusLabel(status: string): string {
  switch (status) {
    case 'pending':
      return 'Ожидает ответа';
    case 'accepted':
      return 'Принято';
    case 'declined':
      return 'Отклонено';
    default:
      return status;
  }
}

export function filterTypeLabel(type: string): string {
  switch (type) {
    case 'all':
      return 'все задачи проекта';
    case 'epic':
      return 'эпик';
    case 'sprint':
      return 'спринт';
    default:
      return type;
  }
}
