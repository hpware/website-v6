import type { HourQueries } from "../../lib/technitium";
import { formatters, niceStep, TipRow, useTooltip } from "../ai-usage/shared";

type Props = {
    hours: HourQueries[];
    locale: string;
    labels: { chart: string; total: string; blocked: string };
};

const HEIGHT = 140;

// Queries per hour over the past day.
export default function QueryChart({ hours, locale, labels }: Props) {
    const formats = formatters(locale);
    const hourFormat = new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Taipei",
    });
    const { bind, element } = useTooltip();
    const peak = Math.max(1, ...hours.map((hour) => hour.total));
    const step = Math.max(1, niceStep(peak / 3));
    const top = Math.ceil(peak / step) * step;
    const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

    return (
        <div role="img" aria-label={labels.chart}>
            <div className="flex gap-2">
                <div className="relative w-10 shrink-0 text-right text-xs text-muted-foreground" style={{ height: HEIGHT }}>
                    {ticks.map((tick) => (
                        <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: (tick / top) * HEIGHT }}>
                            {formats.compact.format(tick)}
                        </span>
                    ))}
                </div>

                <div className="min-w-0 flex-1">
                    <div className="relative" style={{ height: HEIGHT }}>
                        {ticks.map((tick) => (
                            <div
                                key={tick}
                                className="absolute inset-x-0 border-t border-muted-foreground/15"
                                style={{ bottom: (tick / top) * HEIGHT }}
                            />
                        ))}
                        <div className="absolute inset-0 flex gap-[2px]">
                            {hours.map((hour) => (
                                <div
                                    key={hour.time}
                                    className="flex h-full flex-1 items-end hover:opacity-80"
                                    {...bind(
                                        <>
                                            <div className="mb-1 text-muted-foreground">
                                                {hourFormat.format(new Date(hour.time))}
                                            </div>
                                            <TipRow
                                                color="var(--series-queries)"
                                                value={formats.number.format(hour.total)}
                                                label={labels.total}
                                            />
                                            <TipRow value={formats.number.format(hour.blocked)} label={labels.blocked} />
                                        </>,
                                    )}
                                >
                                    <div
                                        className="w-full rounded-t-[4px]"
                                        style={{
                                            height: `${(hour.total / top) * 100}%`,
                                            background: "var(--series-queries)",
                                        }}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="mt-1 flex gap-[2px] text-xs text-muted-foreground">
                        {hours.map((hour, index) => (
                            <span key={hour.time} className="w-0 flex-1 overflow-visible whitespace-nowrap">
                                {index % 6 === 0 && index < hours.length - 2 && hourFormat.format(new Date(hour.time))}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
            {element}
        </div>
    );
}
