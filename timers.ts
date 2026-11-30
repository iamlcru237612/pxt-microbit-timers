// Run any outstanding timers in a dedicated background fiber for ~1ms precision.
control.runInBackground(() => {
    while (true) {
        timer.runTimers()
        basic.pause(1)
    }
})

//% color=#700204 icon="\uf254"
//% groups='[]'
namespace timer {
    interface TimerInfo {
        id: number
        fn: () => void
        delay: number
        loop: boolean
        nextRun: number
        active: boolean
    }

    let timers: TimerInfo[] = []
    let nextId = 1 // Positive integers per MDN spec so IDs are always truthy

    /**
     * Cancels repeated action which was set up using setInterval().
     */
    export function clearInterval(timeoutID: number): void {
        clearTimeout(timeoutID)
    }

    /**
     * Clears the delay set by setTimeout().
     */
    export function clearTimeout(timeoutID: number): void {
        if (!timeoutID || timeoutID <= 0) return
        for (let i = 0; i < timers.length; i++) {
            if (timers[i].id === timeoutID) {
                timers[i].active = false
                timers.splice(i, 1)
                return
            }
        }
    }

    export function runTimers(): void {
        if (timers.length === 0) return

        const now = control.millis()
        // Snapshot active timers so callbacks adding/removing timers don't break iteration
        const snapshot = timers.slice()

        for (let i = 0; i < snapshot.length; i++) {
            const t = snapshot[i]
            // Check t.active in case an earlier callback in this tick cleared this timer
            if (t.active && now >= t.nextRun) {
                if (t.loop) {
                    // Prevent drift while avoiding rapid catch-up bursts after long pauses
                    t.nextRun += t.delay
                    if (t.nextRun <= now) {
                        t.nextRun = now + t.delay
                    }
                } else {
                    clearTimeout(t.id)
                }
                t.fn()
            }
        }
    }

    function createTimer(func: () => void, delay: number, loop: boolean): number {
        const clampedDelay = Math.max(0, delay || 0)
        const id = nextId++
        timers.push({
            id: id,
            fn: func,
            delay: clampedDelay,
            loop: loop,
            nextRun: control.millis() + clampedDelay,
            active: true
        })
        return id
    }

    /**
     * Calls a function with a fixed time delay between each call to that function.
     */
    export function setInterval(func: () => void, delay: number = 0): number {
        return createTimer(func, delay, true)
    }

    /**
     * Calls a function after specified delay.
     */
    export function setTimeout(func: () => void, delay: number = 0): number {
        return createTimer(func, delay, false)
    }

    /**
     * After a certain amount of time, the attached code will run.
     * Blocks after this one will run without waiting.
     */
    //% block="after $time do"
    //% time.defl=500
    //% handlerStatement=1
    //% time.shadow=timePicker
    export function after(time: number, thenDo: () => void): void {
        setTimeout(thenDo, time)
    }

    /**
     * Repeats the attached code on a fixed interval.
     */
    //% block="every $time do"
    //% time.defl=500
    //% handlerStatement=1
    //% time.shadow=timePicker
    export function every(time: number, thenDo: () => void): void {
        setInterval(thenDo, time)
    }

    /**
     * Run the attached code separately from other code.
     * This creates a separate context for "pause" so that pauses
     * within or without this code are separated.
     */
    //% block="separately do"
    //% handlerStatement=1
    export function background(then: () => void): void {
        control.runInBackground(then)
    }

    let debounceTimeouts: { [key: string]: number } = {}
    /**
     * After this block hasn't been called with the given key
     * for a certain amount of time run the attached code.
     * Also known as "debounce".
     */
    //% block="after $key settled for $time do"
    //% time.defl=500
    //% key.defl="action"
    //% handlerStatement=1
    //% time.shadow=timePicker
    export function debounce(key: string, time: number, thenDo: () => void): void {
        const safeKey = "$" + key
        if (debounceTimeouts[safeKey]) {
            clearTimeout(debounceTimeouts[safeKey])
        }
        debounceTimeouts[safeKey] = setTimeout(() => {
            delete debounceTimeouts[safeKey]
            thenDo()
        }, time)
    }

    let throttleTimeouts: { [key: string]: number } = {}
    /**
     * Ensure that the attached code isn't run more than
     * once per time interval for the given key.
     * Also known as "throttle".
     */
    //% block="for $key at most once every $time do"
    //% time.defl=500
    //% key.defl="action"
    //% handlerStatement=1
    //% time.shadow=timePicker
    export function throttle(key: string, time: number, thenDo: () => void): void {
        const safeKey = "$" + key
        if (!throttleTimeouts[safeKey]) {
            throttleTimeouts[safeKey] = setTimeout(() => {
                delete throttleTimeouts[safeKey]
            }, time)
            thenDo()
        }
    }
}
