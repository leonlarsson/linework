import { EFFECTS, effectInfo, newEffect, worksOnGroupAsOne } from "#/doc/effects";
import type { TEffect } from "#/doc/schema";

import {
	Hint,
	Icon,
	IconButton,
	Menu,
	MenuItem,
	MenuPopup,
	MenuTrigger,
	NumberField,
	Section,
	SliderField,
	Switch,
	usePanelFilter,
} from "./kit";

import styles from "./EffectsSection.module.css";

interface IEffectsSectionProps {
	/** The effects shown: a shape's (the first selected one's), or a group's. */
	effects: TEffect[];
	/** Changes the effects where they're kept. `coalesce` names the control, so one drag is one undo step. */
	onChange: (recipe: (effects: TEffect[]) => void, coalesce?: string) => void;
	title?: string;
	/** Tells this section from another's, for remembering which are folded. */
	id?: string;
	/** Its stroke has no dashes, which Flow needs: said under a Flow effect. */
	isUndashed?: boolean;
	/** Says, for a group, which effects work on it as one. */
	isForGroup?: boolean;
}

/** Looping effects, a shape's or a group's: add from the menu, tune or remove each. */
export const EffectsSection = ({
	effects,
	onChange,
	title = "Effects",
	id = "shape-effects",
	isUndashed = false,
	isForGroup = false,
}: IEffectsSectionProps) => {
	const query = usePanelFilter();
	const change = (effectId: string, recipe: (effect: TEffect) => void, control: string) =>
		onChange((list) => {
			const index = effects.findIndex((effect) => effect.id === effectId);
			const effect = list[index];
			if (effect && effect.kind === effects[index]?.kind) {
				recipe(effect);
			}
		}, `effect-${effectId}-${control}`);
	return (
		<Section
			title={title}
			icon="repeat"
			id={id}
			action={
				<Menu>
					<MenuTrigger iconOnly size="sm" chevron={false} label="Add effect" tooltip="Add effect">
						<Icon name="plus" size={14} />
					</MenuTrigger>

					<MenuPopup align="end">
						{EFFECTS.map((info) => (
							<MenuItem
								key={info.kind}
								label={info.label}
								description={info.description}
								onClick={() =>
									onChange((list) => {
										list.push(newEffect(info.kind));
									})
								}
							/>
						))}
					</MenuPopup>
				</Menu>
			}
		>
			{/* Empty, it says how to begin; searched, it keeps out of the way. */}
			{effects.length === 0 && query === "" && <Hint>None yet. Add one with + above.</Hint>}

			{effects.map((effect, index) => {
				const info = effectInfo(effect.kind);
				return (
					<div key={effect.id} className={styles.effect} data-off={!effect.enabled || undefined}>
						<div className={styles.header}>
							<span className={styles.name}>{info.label}</span>

							<Switch
								label={`${info.label} on`}
								checked={effect.enabled}
								onChange={(enabled) =>
									change(
										effect.id,
										(draft) => {
											draft.enabled = enabled;
										},
										"enabled",
									)
								}
							/>

							<IconButton
								icon="trash"
								label={`Remove ${info.label}`}
								size="sm"
								onClick={() =>
									onChange((list) => {
										list.splice(index, 1);
									})
								}
							/>
						</div>

						<SliderField
							label={info.amount.label}
							value={effect.amount}
							min={info.amount.min}
							max={info.amount.max}
							step={info.amount.step}
							suffix={info.amount.suffix}
							onChange={(amount) =>
								change(
									effect.id,
									(draft) => {
										draft.amount = amount;
									},
									"amount",
								)
							}
						/>

						<NumberField
							label="Repeats"
							value={effect.cycleCount}
							min={1}
							max={64}
							step={1}
							onChange={(cycleCount) =>
								change(
									effect.id,
									(draft) => {
										draft.cycleCount = Math.round(cycleCount);
									},
									"cycles",
								)
							}
						/>

						<SliderField
							label="Offset"
							value={Math.round(effect.phase * 100)}
							min={0}
							max={100}
							step={1}
							suffix="%"
							onChange={(value) =>
								change(
									effect.id,
									(draft) => {
										draft.phase = value / 100;
									},
									"phase",
								)
							}
						/>

						{info.hasAngle && (
							<SliderField
								label="Direction"
								value={effect.angle}
								min={-180}
								max={180}
								step={1}
								suffix="°"
								onChange={(angle) =>
									change(
										effect.id,
										(draft) => {
											draft.angle = angle;
										},
										"angle",
									)
								}
							/>
						)}

						{info.hasWaveLength && (
							<SliderField
								label="Wavelength"
								value={effect.waveLength}
								min={4}
								max={600}
								step={1}
								onChange={(waveLength) =>
									change(
										effect.id,
										(draft) => {
											draft.waveLength = waveLength;
										},
										"wavelength",
									)
								}
							/>
						)}

						{effect.kind === "flow" && isUndashed && (
							<Hint tone="warning">Flow needs a dashed stroke. Set a dash length first.</Hint>
						)}

						{isForGroup && !worksOnGroupAsOne(effect.kind) && (
							<Hint>Each shape in the group does this by itself.</Hint>
						)}
					</div>
				);
			})}
		</Section>
	);
};
