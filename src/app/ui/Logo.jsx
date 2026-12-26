// Emblema de Cyberdyne Systems: una C hexagonal abierta con el núcleo dentro
export default function Logo({ className }) {
    return (
        <svg className={className} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
            <path d="M32 2 58 17v9.5l-9 5.2v-9.5L32 12.4 15 22.2v19.6l17 9.8 17-9.8v-2.6l9-5.2V47L32 62 6 47V17Z" />
            <path d="m32 21 9.5 5.5v11L32 43l-9.5-5.5v-11Z" />
        </svg>
    );
}
