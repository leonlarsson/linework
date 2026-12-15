import { Toast } from "@base-ui/react/toast";

/**
 * One toast queue for the whole app. Code anywhere, including outside React (file actions,
 * commands, shortcuts), calls `notify`; `<Toaster />` in the UI shows the queue. Use it
 * instead of `window.alert`.
 */
export const toastManager = Toast.createToastManager();

export type TToastType = "info" | "success" | "error";

/** Errors stay up twice as long, so there's time to read what went wrong. */
export const notify = (title: string, description?: string, type: TToastType = "info") => {
	toastManager.add({ title, description, type, timeout: type === "error" ? 8000 : 4000 });
};
