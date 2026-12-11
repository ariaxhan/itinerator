import { useEffect } from 'react';
import { extractLocations } from '../services/locations.mjs';

export default function RegexMatcher({ text = '', onExtract }) {
  useEffect(() => { if (onExtract) onExtract(extractLocations(text)); }, [text, onExtract]);
  return null;
}
