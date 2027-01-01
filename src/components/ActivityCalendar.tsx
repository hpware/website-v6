import { useEffect, useRef } from "react";
import { formatters, TipRow, useTooltip } from "./ai-usage/shared";

type Props = {
    /** level is the color, 0 to 4. stats are the numbers in the tooltip. */
    days: { date: string; level: number; stats: { value: string; label: string }[] }[];
    color: keyof typeof COLORS;
    locale: string;
};

// From no activity to the most: GitHub's own greens, the tokens page's blues, and Hackatime's orange.
const COLORS = {
    green: [
        "bg-foreground/10",
        "bg-[#9be9a8] dark:bg-[#0e4429]",
        "bg-[#40c463] dark:bg-[#006d32]",
        "bg-[#30a14e] dark:bg-[#26a641]",
        "bg-[#216e39] dark:bg-[#39d353]",
    ],
    blue: [
        "bg-foreground/10",
        "bg-[#b7d3f6] dark:bg-[#104281]",
        "bg-[#6da7ec] dark:bg-[#256abf]",
        "bg-[#2a78d6] dark:bg-[#3987e5]",
        "bg-[#184f95] dark:bg-[#86b6ef]",
    ],
    orange: [
        "bg-foreground/10",
        "bg-[#fcd3a8] dark:bg-[#5a2a0c]",
        "bg-[#f7a55a] dark:bg-[#96450f]",
        "bg-[#df7420] dark:bg-[#dd6b1c]",
        "bg-[#9c4a0c] dark:bg-[#fdae6b]",
    ],
};

const utcDate = (date: string) => new Date(`${date}T00:00:00Z`);

// The past year like on a GitHub profile: one column per week, Sunday on top.
export default function ActivityCalendar({ days, color, locale }: Props) {
    const formats = formatters(locale);
    const { bind, element, hide } = useTooltip();
    const scroller = useRef<HTMLDivElement>(null);

    // Start at the latest weeks on narrow screens.
    useEffect(() => {
        scroller.current?.scrollTo({ left: scroller.current.scrollWidth });
    }, []);

    const firstWeekday = days[0] ? utcDate(days[0].date).getUTCDay() : 0;
    const column = (index: number) => Math.floor((index + firstWeekday) / 7) + 2;
    const lastColumn = column(days.length - 1);

    return (
        <div ref={scroller} className="mt-3 overflow-x-auto" onScroll={hide}>
            <div
                className="grid gap-[3px] p-px text-xs leading-none text-muted-foreground"
                // Weeks share the full width, but never get smaller than 9px: then it scrolls.
                style={{ gridTemplateColumns: `28px repeat(${lastColumn - 1}, minmax(9px, 1fr))`, gridTemplateRows: "16px" }}
            >
                {[1, 3, 5].map((weekday) => (
                    <span key={weekday} className="flex h-0 items-center self-center text-[10px]" style={{ gridColumn: 1, gridRow: weekday + 2 }}>
                        {formats.weekday.format(new Date(Date.UTC(2023, 0, 1 + weekday)))}
                    </span>
                ))}
                {days.map(({ date, level, stats }, index) => (
                    <span
                        key={date}
                        className={`aspect-square rounded-[2px] hover:outline-1 hover:outline-foreground ${COLORS[color][level]}`}
                        style={{ gridColumn: column(index), gridRow: utcDate(date).getUTCDay() + 2 }}
                        {...bind(
                            <>
                                <div className="mb-1 text-muted-foreground">{formats.day.format(utcDate(date))}</div>
                                {stats.map((stat) => <TipRow key={stat.label} {...stat} />)}
                            </>,
                        )}
                    />
                ))}
                {days.map(({ date }, index) =>
                    // No label in the last two weeks: it would stick out of the calendar.
                    date.endsWith("-01") && column(index) < lastColumn - 1 ? (
                        <span key={date} className="w-0 whitespace-nowrap" style={{ gridColumn: column(index), gridRow: 1 }}>
                            {formats.monthShort.format(utcDate(date))}
                        </span>
                    ) : null,
                )}
            </div>
            {element}
        </div>
    );
}
