/* tslint:disable */
/* eslint-disable */

export function compute_atomic_spectrum(input: string): string;

export function compute_attenuation(input: string): string;

export function compute_bell(input: string): string;

export function compute_compton(energy_kev: number, steps: number): string;

export function compute_decay(input: string): string;

export function compute_dose(input: string): string;

export function compute_grating(input: string): string;

export function compute_malus(input: string): string;

export function compute_michelson(input: string): string;

export function compute_photoelectric(input: string): string;

export function compute_polarization_train(input: string): string;

export function compute_schrodinger(input: string): string;

export function compute_solar_spectrum(steps: number): string;

export function compute_young(input: string): string;

export function engine_version(): string;

export function get_atomic_lines(element: string): string;

export function get_fraunhofer_lines(): string;

export function get_refractive_index(material: string, wl_nm: number): number;

export function identify_element(input: string): string;

export function init(): void;

export function photon_energy_ev(wl_nm: number): number;

export function run_fdtd(input: string): string;

export function run_simulation(input: string): string;

export function wavelength_to_color(wl: number): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly compute_atomic_spectrum: (a: number, b: number, c: number) => void;
    readonly compute_attenuation: (a: number, b: number, c: number) => void;
    readonly compute_bell: (a: number, b: number, c: number) => void;
    readonly compute_compton: (a: number, b: number, c: number) => void;
    readonly compute_decay: (a: number, b: number, c: number) => void;
    readonly compute_dose: (a: number, b: number, c: number) => void;
    readonly compute_grating: (a: number, b: number, c: number) => void;
    readonly compute_malus: (a: number, b: number, c: number) => void;
    readonly compute_michelson: (a: number, b: number, c: number) => void;
    readonly compute_photoelectric: (a: number, b: number, c: number) => void;
    readonly compute_polarization_train: (a: number, b: number, c: number) => void;
    readonly compute_schrodinger: (a: number, b: number, c: number) => void;
    readonly compute_solar_spectrum: (a: number, b: number) => void;
    readonly compute_young: (a: number, b: number, c: number) => void;
    readonly engine_version: (a: number) => void;
    readonly get_atomic_lines: (a: number, b: number, c: number) => void;
    readonly get_fraunhofer_lines: (a: number) => void;
    readonly get_refractive_index: (a: number, b: number, c: number) => number;
    readonly identify_element: (a: number, b: number, c: number) => void;
    readonly photon_energy_ev: (a: number) => number;
    readonly run_fdtd: (a: number, b: number, c: number) => void;
    readonly run_simulation: (a: number, b: number, c: number) => void;
    readonly wavelength_to_color: (a: number, b: number) => void;
    readonly init: () => void;
    readonly __wbindgen_export: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export2: (a: number, b: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
