import stamp from './seal/selo.svg?raw';

const SYMBOL = 'M25.89 8.50A48 48 0 0 1 74.11 8.50L50.00 63.18ZM81.11 13.45A48 48 0 0 1 95.91 36.00H71.17ZM18.89 13.45L50.00 84.00A34 34 0 0 0 82.65 59.50H60.80L66.76 46.00H97.83A48 48 0 1 1 18.89 13.45Z';

/** Author's mark. It always takes the colour of the text around it. */
export const Symbol = ({ size = 22 }: { size?: number }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d={SYMBOL} />
  </svg>
);

/** The full stamp, once per page. The file comes with the repository, so its markup is ours. */
export const Stamp = () => <div className="stamp" dangerouslySetInnerHTML={{ __html: stamp }} />;
