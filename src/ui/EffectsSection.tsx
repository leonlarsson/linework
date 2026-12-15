import { EFFECTS, effectInfo, newEffect } from "#/doc/effects";
import type { TEffect, TShape } from "#/doc/schema";
import { changeShapes } from "#/editor/change";

import {
	Hint,
	IconButton,
	Menu,
	MenuItem,
	MenuPopup,
	MenuTrigger,
	NumberField,
	Section,
	SliderField,
	Switch,
} from "./kit";

import styles from "./EffectsSection.module.css";

interface IEffectsSectionProps {
	shape: TShape;
	shapeIds: string[];
}

/** A shape's looping effects: add from the menu, tune or remove each. */
export const EffectsSection = ({ shape, shapeIds }: IEffectsSectionProps) => {
	// Effects are edited on the first shape and copied to the rest of the selection as they are.
	const change = (effectId: string, recipe: (effect: TEffect) => void, control: string) =>
		changeShapes(
			shapeIds,
			(draft) => {
				const index = shape.effects.findIndex((effect) => effect.id === effectId);
				const effect = draft.effects[index];
				if (effect && effect.kind === shape.effects[index]?.kind) {
					recipe(effect);
				}
			},
			`effect-${effectId}-${control}`,
		);
	return (
		<Section
			title="Effects"
			icon="sparkles"
			id="shape-effects"
			action={
				<Menu>
					<MenuTrigger iconOnly label="Add an effect" tooltip="Add an effect">
						+
					</MenuTrigger>

					<MenuPopup align="end">
						{EFFECTS.map((info) => (
							<MenuItem
								key={info.kind}
								label={info.label}
								description={info.description}
								onClick={() =>
									changeShapes(shapeIds, (draft) => {
										draft.effects.push(newEffect(info.kind));
									})
								}
							/>
						))}
					</MenuPopup>
				</Menu>
			}
		>
			{shape.effects.length === 0 && (
				<Hint>
					Effects move a shape by themselves, round and round: pulse, spin, wiggle, draw on. They
					always loop seamlessly. Add one with the + above.
				</Hint>
			)}

			{shape.effects.map((effect, index) => {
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
									changeShapes(shapeIds, (draft) => {
										draft.effects.splice(index, 1);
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
							label="Times per loop"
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
							label="Starts at"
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
								label="Wave length"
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

						{effect.kind === "flow" && shape.stroke.dashLength === 0 && (
							<Hint tone="warning">
								Nothing to see yet: give the stroke a dash length, and the dashes will march.
							</Hint>
						)}
					</div>
				);
			})}
		</Section>
	);
};
