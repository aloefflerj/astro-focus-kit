/** Rounds down, so that 100 always means finished. */
export const percentOf = (done: number, total: number): number =>
    Math.floor((done / total) * 100);

/** "20 of 151 drawings, 13%", or only "13%" when what is counted is the percentage. */
export function progressText(done: number, total: number, unit: string): string {
    const percent = `${percentOf(done, total)}%`;
    return unit === '%' && total === 100
        ? percent
        : `${done} of ${total} ${unit}, ${percent}`;
}
