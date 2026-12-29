import { useEffect, useRef } from "react";
import { formatters, TipRow, useTooltip } from "./ai-usage/shared";

type Props = {
    /** level is the color, 0 to 4. stats are the numbers in the tooltip. */
    days: { date: string; level: number; stats: { value: string; label: string }[] }[];
    locale: string;
};

const utcDate = (date: string) => new Date(`${date}T00:00:00Z`);

// The past year like on a GitHub profile: one column per week, Sunday on top.
export default function ActivityCalendar({ days, locale }: Props) {
    const formats = formatters(locale);
    const { bind, element, hide } = useTooltip();
    const scroller = useRef<HTMLDivElement>(null);

    // Start at the latest weeks on narrow screens.
    useEffect(() => {
        scroller.current?.scrollTo({ left: scroller.current.scrollWidth });
    }, []);

    const firstWeekday = days[0] ? utcDate(days[0].date).getUTCDay() : 0;
    const columns = Math.ceil((days.length + firstWeekday) / 7);

    return (
        <div ref={scroller} className="mt-4 flex-1 overflow-x-auto" onScroll={hide}>
            <div
                className="grid h-full grid-flow-col grid-rows-7 gap-[3px] p-px"
                style={{ gridTemplateColumns: `repeat(${columns}, minmax(9px, 1fr))` }}
            >
                {days.map(({ date, level, stats }, index) => (
                    <span
                        key={date}
                        className="cell hover:outline-1 hover:outline-foreground"
                        data-level={level}
                        style={{
                            gridColumn: Math.floor((index + firstWeekday) / 7) + 1,
                            gridRow: utcDate(date).getUTCDay() + 1,
                            "--fill": `${level * 22 + 12}%`,
                        } as React.CSSProperties}
                        {...bind(
                            <>
                                <div className="mb-1 text-muted-foreground">{formats.day.format(utcDate(date))}</div>
                                {stats.map((stat) => <TipRow key={stat.label} {...stat} />)}
                            </>,
                        )}
                    />
                ))}
            </div>
            {element}
        </div>
    );
}
