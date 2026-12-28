/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * useSheet — slide-in, slide-out and drag-to-close for the bottom sheets.
 *
 * Buttons inside a sheet must spread SHEET_PRESS. While a native-driver animation runs, React
 * Native still measures the buttons at their starting place (below the screen), and Pressable
 * drops a tap whose finger moves at all "outside" the button. The sheet used to open with a
 * spring that looked finished after 0.13s but only settled after 1.1s, so for a second after
 * opening it, picking a tab or adding one often needed a second tap.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, PanResponder } from 'react-native';

export const SHEET_PRESS = { pressRetentionOffset: { top: 4000, bottom: 4000, left: 1000, right: 1000 } };

export const useSheet = (visible, onClose, animation) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const scrimOpacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(false);

  const slide = (toValue, duration) =>
    Animated.timing(translateY, { toValue, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true });

  useEffect(() => {
    const offset = Dimensions.get('window').height;
    if (visible) {
      setMounted(true);
      translateY.setValue(offset);
      scrimOpacity.setValue(0);
      Animated.parallel([
        slide(0, animation.normal),
        Animated.timing(scrimOpacity, { toValue: 1, duration: animation.fast, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      // Quick, because the closing sheet still catches touches meant for what is under it.
      Animated.parallel([
        slide(offset, animation.fast),
        Animated.timing(scrimOpacity, { toValue: 0, duration: animation.fast, useNativeDriver: true }),
        // Not finished: the sheet was opened again meanwhile and must stay.
      ]).start(({ finished }) => finished && setMounted(false));
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5,
    onPanResponderMove: (_, g) => {
      if (g.dy > 0) translateY.setValue(g.dy);
    },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 100 || g.vy > 0.8) onClose();
      else slide(0, animation.fast).start();
    },
  }), [onClose, translateY, animation]); // eslint-disable-line react-hooks/exhaustive-deps

  return { mounted, translateY, scrimOpacity, panHandlers: panResponder.panHandlers };
};
