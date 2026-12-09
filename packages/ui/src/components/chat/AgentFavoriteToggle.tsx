import type React from 'react';
import { Icon } from '@/components/icon/Icon';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export const AgentFavoriteToggle: React.FC<{
    favorite: boolean;
    onToggle: () => void;
    className?: string;
}> = ({ favorite, onToggle, className }) => {
    const { t } = useI18n();
    const label = favorite ? t('chat.modelControls.removeFromFavorites') : t('chat.modelControls.agentFavoriteAdd');
    const keepFromRow = (event: React.SyntheticEvent) => {
        event.preventDefault();
        event.stopPropagation();
    };
    return (
        <button
            type="button"
            aria-pressed={favorite}
            aria-label={label}
            title={label}
            onPointerDown={keepFromRow}
            onPointerUp={keepFromRow}
            onMouseUp={keepFromRow}
            onClick={(event) => {
                keepFromRow(event);
                onToggle();
            }}
            className={cn(
                'flex h-5 w-5 flex-shrink-0 items-center justify-center rounded hover:text-primary/80',
                favorite ? 'text-primary' : 'text-muted-foreground',
                className,
            )}
        >
            <Icon name={favorite ? 'star-fill' : 'star'} className="h-3.5 w-3.5" />
        </button>
    );
};
