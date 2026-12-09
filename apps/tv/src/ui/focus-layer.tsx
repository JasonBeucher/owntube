import {
  type ComponentRef,
  forwardRef,
  type ReactNode,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import {
  type StyleProp,
  StyleSheet,
  TVFocusGuideView,
  View,
  type ViewStyle,
} from "react-native";

export type FocusLayerHandle = { focus: () => void };

type Props = {
  /** Drawn at all. Hidden layers drop out of the focus search entirely. */
  visible?: boolean;
  /** Takes D-pad focus whenever this flips to true. */
  active: boolean;
  /**
   * Off for the activation that happens while the rail keeps focus (Back
   * from the rail switching to Home).
   */
  claimFocus?: boolean;
  /**
   * Keeps D-pad focus inside: pages and menus drawn over other focusable
   * content would otherwise leak focus to whatever sits underneath.
   * "vertical" (tabs) only blocks Up/Down, so Left still reaches the rail but
   * pressing Down at the bottom of a screen can't fall into it.
   */
  trap?: boolean | "vertical";
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A focus scope that remembers the last focused child (TVFocusGuideView
 * autoFocus) and restores it when it becomes active again — returning from the
 * player lands exactly on the card that was opened.
 *
 * The guide's own props never change after mount: re-applying them makes
 * Android forget the remembered child. Visibility lives on the wrapper.
 */
export const FocusLayer = forwardRef<FocusLayerHandle, Props>(
  function FocusLayer(
    {
      visible = true,
      active,
      claimFocus = true,
      trap = false,
      style,
      children,
    },
    ref,
  ) {
    const guideRef = useRef<ComponentRef<typeof TVFocusGuideView>>(null);
    const focus = () => guideRef.current?.requestTVFocus();
    const claimFocusRef = useRef(claimFocus);
    claimFocusRef.current = claimFocus;

    useImperativeHandle(ref, () => ({ focus }));

    useEffect(() => {
      if (!active || !visible || !claimFocusRef.current) return;
      // A tick later, so the wrapper's display change has reached native.
      const timer = setTimeout(() => guideRef.current?.requestTVFocus(), 0);
      return () => clearTimeout(timer);
    }, [active, visible]);

    return (
      <View style={[style ?? styles.fill, !visible && styles.hidden]}>
        <TVFocusGuideView
          ref={guideRef}
          autoFocus
          trapFocusUp={trap !== false}
          trapFocusDown={trap !== false}
          trapFocusLeft={trap === true}
          trapFocusRight={trap === true}
          style={styles.fill}
        >
          {children}
        </TVFocusGuideView>
      </View>
    );
  },
);

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: "none" },
});
