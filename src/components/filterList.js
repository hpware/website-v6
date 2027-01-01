// Inline, so a link like ?tag=food is filtered before the page first shows. Rerun, because the
// client router would skip it when going from one filtered page to another.
(() => {
    const form = document.querySelector("[data-filters]");
    const items = [...document.querySelectorAll("[data-item]")];
    const groups = [...document.querySelectorAll("[data-group]")];

    const values = () => [...new FormData(form)].filter(([, value]) => value.trim());

    let filtering = false;
    const wasOpen = new Map();
    function filter() {
        const active = values();
        const changed = filtering !== active.length > 0;
        filtering = active.length > 0;
        for (const item of items) {
            item.hidden = !active.every(([name, value]) =>
                name === "q"
                    ? item.dataset.search.toLowerCase().includes(value.trim().toLowerCase())
                    : item.dataset[name] === value,
            );
        }
        for (const group of groups) {
            const matches = group.querySelectorAll("[data-item]:not([hidden])");
            group.hidden = matches.length === 0;
            const fold = group.querySelector("details");
            if (fold && changed) {
                if (filtering) wasOpen.set(fold, fold.open);
                fold.open = filtering || wasOpen.get(fold);
            }
            const count = group.querySelector("[data-group-count]");
            if (count) count.textContent = String(matches.length);
        }
        document.querySelector("[data-empty]").hidden = groups.some((group) => !group.hidden);
    }

    for (const [name, value] of new URLSearchParams(location.search)) {
        const field = form.elements.namedItem(name);
        if (field) field.value = value;
    }
    filter();

    form.addEventListener("input", (event) => {
        // Half-typed Chinese characters aren't worth searching for.
        if (!event.isComposing) filter();
    });
    form.addEventListener("compositionend", filter);
    form.addEventListener("submit", (event) => event.preventDefault());
    // Keep the filters in the URL, so they can be shared and survive going back.
    form.addEventListener("change", () => {
        const url = new URL(location.href);
        for (const [name, value] of new FormData(form)) {
            if (value.trim()) url.searchParams.set(name, value);
            else url.searchParams.delete(name);
        }
        history.replaceState(history.state, "", url);
    });
})();
