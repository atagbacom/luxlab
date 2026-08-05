// Les plugins @luxlab/* sont encore en JavaScript brut (pas de migration TS
// prévue tant qu'ils n'ont pas de suite de tests). Cette déclaration leur
// donne un type minimal pour que `useRegistry.ts` puisse les charger
// dynamiquement sans erreur de compilation, sans prétendre en connaître
// la forme exacte tant qu'ils n'exportent pas de types.
declare module '../../plugins/@luxlab/*/index.js' {
    const plugin: unknown
    export default plugin
}
