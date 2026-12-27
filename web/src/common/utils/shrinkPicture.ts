import { MAX_PICTURE_BYTES } from '@afk/shared/world';

const SIDES = [1600, 1280, 1024, 800, 600, 400];
const QUALITIES = [0.85, 0.7, 0.55];

export class NotAPictureError extends Error {}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
    new Promise<Blob | null>(done => canvas.toBlob(done, type, quality));

/** Draws the picture again, small enough to keep. Where it was taken is lost on the way. */
export async function shrinkPicture(
    file: Blob,
    { maxBytes = MAX_PICTURE_BYTES, maxSide = SIDES[0] } = {}
): Promise<Blob> {
    const picture = await createImageBitmap(file).catch(() => {
        throw new NotAPictureError();
    });
    try {
        const longest = Math.max(picture.width, picture.height);
        for (const side of SIDES.filter(one => one <= maxSide)) {
            const scale = Math.min(1, side / longest);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(picture.width * scale));
            canvas.height = Math.max(1, Math.round(picture.height * scale));
            const context = canvas.getContext('2d');
            if (!context) break;
            // Drawings without a background would turn black as JPEG
            context.fillStyle = '#fff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(picture, 0, 0, canvas.width, canvas.height);
            for (const quality of QUALITIES) {
                // Safari can't write WebP and answers with a big PNG instead
                let blob = await encode(canvas, 'image/webp', quality);
                if (blob?.type !== 'image/webp')
                    blob = await encode(canvas, 'image/jpeg', quality);
                if (blob && blob.size <= maxBytes) return blob;
            }
        }
    } finally {
        picture.close();
    }
    throw new NotAPictureError();
}
