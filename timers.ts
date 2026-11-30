// Run outstanding timers in a dedicated background fiber with dynamic sleep.
control.runInBackground(() => {
    while (true) {
        const wait = timer.runTimers()
        basic.pause(wait)
    }
})

//% color=#700204 icon="\uf254"
//% groups='["Timers", "Rate Limiting", "Control"]'
namespace timer {
    interface TimerInfo {
        id: number
        key: string
        fn: () => void
        delay: number
        loop: boolean
        nextRun: number
        active: boolean
        running: boolean
    }

    let timers: TimerInfo[] = []
    let nextId = 1
    let isTicking = false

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
                if (!isTicking) {
                    timers.splice(i, 1)
                }
                return
            }
        }
    }

    /**
     * Cancels any active timer(s) matching the given name.
     */
    //% block="cancel timer $key"
    //% key.defl="timer1"
    //% group="Control"
    export function cancel(key: string): void {
        if (!key) return
        for (let i = timers.length - 1; i >= 0; i--) {
            if (timers[i].key === key) {
                timers[i].active = false
                if (!isTicking) {
                    timers.splice(i, 1)
                }
            }
        }
    }

    /**
     * Cancels all active timers, intervals, debounces, and throttles.
     */
    //% block="cancel all timers"
    //% group="Control"
    export function cancelAll(): void {
        for (let i = 0; i < timers.length; i++) {
            timers[i].active = false
        }
        if (!isTicking) {
            timers = []
        }
        debounceTimeouts = {}
        throttleTimeouts = {}
    }

    /**
     * Runs due timers and returns recommended sleep time (ms) until the next timer.
     */
    export function runTimers(): number {
        if (timers.length === 0) return 20

        const now = control.millis()
        let nextWake = now + 50
        let needsCleanup = false
        isTicking = true

        // Iterate up to initial length so newly added timers don't double-fire mid-tick
        const count = timers.length
        for (let i = 0; i < count; i++) {
            const t = timers[i]
            if (!t.active) {
                needsCleanup = true
                continue
            }

            if (now >= t.nextRun) {
                if (t.loop) {
                    // Advance schedule without drift
                    t.nextRun += t.delay
                    if (t.nextRun <= now) {
                        t.nextRun = now + t.delay
                    }
                    if (t.nextRun < nextWake) {
                        nextWake = t.nextRun
                    }

                    // Prevent overlapping runs if previous fiber is still paused
                    if (!t.running) {
                        t.running = true
                        control.runInBackground(() => {
                            t.fn()
                            t.running = false
                        })
                    }
                } else {
                    t.active = false
                    needsCleanup = true
                    control.runInBackground(t.fn)
                }
            } else if (t.nextRun < nextWake) {
                nextWake = t.nextRun
            }
        }

        isTicking = false

        // Single-pass in-place compaction compatible with MakeCode STS
        if (needsCleanup) {
            let writeIdx = 0
            for (let readIdx = 0; readIdx < timers.length; readIdx++) {
                if (timers[readIdx].active) {
                    timers[writeIdx++] = timers[readIdx]
                }
            }
            if (writeIdx === 0) {
                timers = []
            } else if (writeIdx < timers.length) {
                timers.splice(writeIdx, timers.length - writeIdx)
            }
        }

        const sleep = nextWake - control.millis()
        return sleep > 1 ? sleep : 1
    }

    function createTimer(func: () => void, delay: number, loop: boolean, key: string = null): number {
        const clampedDelay = Math.max(0, delay || 0)
        const id = nextId++
        timers.push({
            id: id,
            key: key || "",
            fn: func,
            delay: clampedDelay,
            loop: loop,
            nextRun: control.millis() + clampedDelay,
            active: true,
            running: false
        })
        return id
    }

    /**
     * Calls a function with a fixed time delay between each call to that function.
     */
    export function setInterval(func: () => void, delay: number = 0, key: string = null): number {
        return createTimer(func, delay, true, key)
    }

    /**
     * Calls a function after specified delay.
     */
    export function setTimeout(func: () => void, delay: number = 0, key: string = null): number {
        return createTimer(func, delay, false, key)
    }

    /**
     * After a certain amount of time, the attached code will run.
     * Blocks after this one will run without waiting.
     */
    //% block="after $time do||as $key"
    //% time.defl=500
    //% key.defl="timer1"
    //% handlerStatement=1
    //% time.shadow=timePicker
    //% expandableArgumentMode="toggle"
    //% group="Timers"
    export function after(time: number, thenDo: () => void, key: string = null): void {
        setTimeout(thenDo, time, key)
    }

    /**
     * Repeats the attached code on a fixed interval.
     */
    //% block="every $time do||as $key"
    //% time.defl=500
    //% key.defl="timer1"
    //% handlerStatement=1
    //% time.shadow=timePicker
    //% expandableArgumentMode="toggle"
    //% group="Timers"
    export function every(time: number, thenDo: () => void, key: string = null): void {
        setInterval(thenDo, time, key)
    }

    /**
     * Run the attached code separately from other code.
     * This creates a separate context for "pause" so that pauses
     * within or without this code are separated.
     */
    //% block="separately do"
    //% handlerStatement=1
    //% group="Timers"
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
    //% group="Rate Limiting"
    export function debounce(key: string, time: number, thenDo: () => void): void {
        const safeKey = "$" + key
        if (debounceTimeouts[safeKey]) {
            clearTimeout(debounceTimeouts[safeKey])
        }
        debounceTimeouts[safeKey] = setTimeout(() => {
            debounceTimeouts[safeKey] = 0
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
    //% group="Rate Limiting"
    export function throttle(key: string, time: number, thenDo: () => void): void {
        const safeKey = "$" + key
        if (!throttleTimeouts[safeKey]) {
            throttleTimeouts[safeKey] = setTimeout(() => {
                throttleTimeouts[safeKey] = 0
            }, time)
            thenDo()
        }
    }
}
