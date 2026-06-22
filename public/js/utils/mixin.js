// Copies all methods (which are non-enumerable on a class prototype) from each
// source class onto the target class prototype, so a large class can be split
// across files while every `this.method()` call site keeps working unchanged.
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
