export class NqpSubscriptionManager {
    private readonly timers = new Map<
        string,
        ReturnType<typeof setInterval>
    >();

    subscribe(
        id: string,
        intervalMs: number,
        run: () => Promise<void>,
    ): void {
        this.unsubscribe(id);

        this.timers.set(
            id,
            setInterval(() => {
                void run();
            }, Math.max(250, intervalMs)),
        );
    }

    unsubscribe(id: string): void {
        const t = this.timers.get(id);

        if (t) clearInterval(t);

        this.timers.delete(id);
    }

    close(): void {
        for (const id of this.timers.keys()) {
            this.unsubscribe(id);
        }
    }
}
