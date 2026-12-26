import type { FieldStatus, ScoutingStatus, StockStatus } from '../../types/taniscope';

type AnyStatus = FieldStatus | StockStatus | ScoutingStatus;

interface StatusStyle {
    dotColor: string;
    textColor: string;
    label: string;
}

const STATUS_MAP: Record<AnyStatus, StatusStyle> = {
    sehat: { dotColor: '#5C6F2B', textColor: '#405224', label: 'Sehat' },
    waspada: { dotColor: '#DE802B', textColor: '#7A4315', label: 'Waspada' },
    kritis: { dotColor: '#C94A38', textColor: '#7A3023', label: 'Kritis' },
    surplus: { dotColor: '#5C6F2B', textColor: '#405224', label: 'Surplus' },
    aman: { dotColor: '#686B47', textColor: '#454A36', label: 'Aman' },
    defisit: { dotColor: '#C94A38', textColor: '#7A3023', label: 'Defisit' },
    open: { dotColor: '#AF601F', textColor: '#693C1B', label: 'Terbuka' },
    ditindaklanjuti: { dotColor: '#6C7130', textColor: '#4A4E23', label: 'Ditindaklanjuti' },
    selesai: { dotColor: '#5C6F2B', textColor: '#354A22', label: 'Selesai' },
};

export function getStatusLabel(status: AnyStatus): string {
    return STATUS_MAP[status]?.label ?? status;
}

export function StatusIndicator({
    status,
    className = '',
    dotSize = 8,
}: {
    status: AnyStatus;
    className?: string;
    dotSize?: number;
}) {
    const style = STATUS_MAP[status] ?? { dotColor: '#5E6452', textColor: '#232B14', label: status };

    return (
        <span className={`inline-flex items-center gap-2 text-sm font-medium ${className}`}>
            <span
                aria-hidden="true"
                className="inline-block shrink-0 rounded-full"
                style={{
                    width: `${dotSize}px`,
                    height: `${dotSize}px`,
                    backgroundColor: style.dotColor,
                }}
            />
            <span style={{ color: style.textColor }}>{style.label}</span>
        </span>
    );
}
