// copies methods from each source class onto the target prototype,
// so the big game class can be split across files
export function applyMixin(TargetClass, ...sources) {
    for (const source of sources) {
        for (const name of Object.getOwnPropertyNames(source.prototype)) {
            if (name === 'constructor') {
                continue;
            }
            Object.defineProperty(
                TargetClass.prototype,
                name,
                Object.getOwnPropertyDescriptor(source.prototype, name)
            );
        }
    }
}
