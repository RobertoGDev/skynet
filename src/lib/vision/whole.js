import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';

// MediaRecorder graba a trozos, y al compartirlo muchas aplicaciones solo leen el primero: 30 segundos se quedan en uno.
// Aquí se rehace el archivo con un índice único y la duración al principio. No se vuelve a comprimir: tarda un instante.
export async function wholeVideo(blob, type) {
    const target = new BufferTarget(), mp4 = type === 'video/mp4';
    const work = await Conversion.init({
        input: new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }),
        output: new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target }),
        showWarnings: false
    });
    // Mejor el original que un vídeo sin imagen o sin sonido
    if (!work.isValid || work.discardedTracks.length) throw new Error('Pistas no compatibles');
    await work.execute();
    return new Blob([target.buffer], { type });
}
