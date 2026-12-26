import {useCallback, useEffect, useRef, useState} from 'react';

// How long "Impressão de Preparo" stays highlighted after the label printer link scrolls to it.
export const PREPARATION_PRINTING_HIGHLIGHT_MS = 1600;
// Leave a bit of the previous content visible above the section title.
const SCROLL_OFFSET = 12;

/**
 * ui-common#294: the label printer warning on DISPLAY devices links to "Impressão de Preparo".
 * The section reports its y inside the ScrollView content (onLayout); the link scrolls there and
 * highlights the section for a moment so the user sees where to choose the printer.
 */
export default function usePreparationPrintingLink() {
  const scrollRef = useRef(null);
  const sectionY = useRef(null);
  const timer = useRef(null);
  const [highlighted, setHighlighted] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onPreparationPrintingLayout = useCallback(event => {
    sectionY.current = event?.nativeEvent?.layout?.y ?? null;
  }, []);

  const goToPreparationPrinting = useCallback(() => {
    if (sectionY.current !== null) {
      scrollRef.current?.scrollTo?.({y: Math.max(0, sectionY.current - SCROLL_OFFSET), animated: true});
    }
    setHighlighted(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHighlighted(false), PREPARATION_PRINTING_HIGHLIGHT_MS);
  }, []);

  return {
    scrollRef,
    onPreparationPrintingLayout,
    goToPreparationPrinting,
    preparationPrintingHighlighted: highlighted,
  };
}
