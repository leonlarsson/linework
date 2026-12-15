import { AlertDialog } from "@base-ui/react/alert-dialog";
import type { ReactNode } from "react";

import { Button } from "./Button";
import { releaseFocusAfterClosing } from "./focus";
import { useDialogDrag } from "./useDialogDrag";

import styles from "./Dialog.module.css";

interface IConfirmDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** The question, e.g. "Replace this drawing?". */
	title: string;
	/** What saying yes does, in a line or two. */
	description?: ReactNode;
	confirmLabel: string;
	onConfirm: () => void;
	/** The confirm button warns in red: the action deletes or replaces something. */
	danger?: boolean;
	/** What the button that closes it without acting says; "Cancel" by default. */
	cancelLabel?: string;
}

/**
 * A modal yes/no question. Use it instead of `window.confirm`. Cancel and Escape close it
 * without acting (a press outside doesn't, so a stray click never answers); its title bar moves it.
 */
export const ConfirmDialog = ({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel,
	onConfirm,
	danger,
	cancelLabel = "Cancel",
}: IConfirmDialogProps) => {
	const dragHandle = useDialogDrag();
	return (
		<AlertDialog.Root
			open={open}
			onOpenChange={(next) => onOpenChange(next)}
			onOpenChangeComplete={(next) => {
				if (!next) {
					releaseFocusAfterClosing();
				}
			}}
		>
			<AlertDialog.Portal>
				<AlertDialog.Backdrop className={styles.backdrop} />

				<AlertDialog.Popup
					className={styles.popup}
					data-question=""
					finalFocus={(closeType) => closeType === "keyboard"}
				>
					<AlertDialog.Title className={styles.title} {...dragHandle}>
						{title}
					</AlertDialog.Title>

					{description && (
						<AlertDialog.Description className={styles.description}>
							{description}
						</AlertDialog.Description>
					)}

					<div className={styles.actions}>
						<Button onClick={() => onOpenChange(false)}>{cancelLabel}</Button>

						<Button
							variant={danger ? "danger" : "primary"}
							onClick={() => {
								onConfirm();
								onOpenChange(false);
							}}
						>
							{confirmLabel}
						</Button>
					</div>
				</AlertDialog.Popup>
			</AlertDialog.Portal>
		</AlertDialog.Root>
	);
};
