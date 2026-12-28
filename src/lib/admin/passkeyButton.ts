export function bindPasskeyButton(selector: string, action: () => Promise<void>) {
    const button = document.querySelector<HTMLButtonElement>(selector);
    const errorText = document.querySelector<HTMLElement>("[data-passkey-error]");
    if (!button || !errorText) return;

    button.addEventListener("click", async () => {
        button.disabled = true;
        errorText.hidden = true;
        try {
            await action();
        } catch (error) {
            // Closing the passkey prompt also raises NotAllowedError.
            if (error instanceof Error && error.name === "NotAllowedError") return;
            errorText.textContent = error instanceof Error ? error.message : String(error);
            errorText.hidden = false;
        } finally {
            button.disabled = false;
        }
    });
}
