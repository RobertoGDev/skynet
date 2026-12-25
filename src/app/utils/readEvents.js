// Lee un flujo NDJSON (un objeto JSON por línea) y entrega cada evento.
export async function* readEvents(body) {
    const reader = body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = '';
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (pending + value).split('\n');
        pending = lines.pop();
        for (const line of lines) {
            if (line) yield JSON.parse(line);
        }
    }
    if (pending) yield JSON.parse(pending);
}
