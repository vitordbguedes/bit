import stamp from './seal/selo.svg?raw';

const SYMBOL = 'M25.91 8.48A48 48 0 0 1 74.09 8.48L50.00 67.83ZM18.87 13.47L50.00 90.17L62.98 58.20L97.29 58.20A48 48 0 1 1 18.87 13.47ZM81.13 13.47A48 48 0 0 1 98.00 49.80L66.38 49.80Z';

/** Author's mark. It always takes the colour of the text around it. */
export const Symbol = ({ size = 22 }: { size?: number }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d={SYMBOL} />
  </svg>
);

/** The full stamp, once per page. The file comes with the repository, so its markup is ours. */
export const Stamp = () => <div className="stamp" dangerouslySetInnerHTML={{ __html: stamp }} />;
