import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  StyleProp,
  ViewStyle,
  Platform,
  Animated,
  Easing,
} from "react-native";
import { isImageUrl } from "../../utils/metadataParser";
import {
  cacheThumbnailLocally,
  deleteCachedThumbnail,
  getCachedThumbnailUri,
} from "../../utils/thumbnailCache";

interface LinkThumbnailProps {
  image?: string;
  tags?: string[];
  symbolSize?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

function getVisualFallback(image?: string, tags: string[] = []) {
  const imgType =
    !isImageUrl(image) && image
      ? image
      : tags.includes("resep")
      ? "food"
      : tags.includes("interior")
      ? "home"
      : tags.includes("jepang")
      ? "travel"
      : tags.some((t) => t.includes("video") || t.includes("reel"))
      ? "video"
      : tags.some((t) => t.includes("ui") || t.includes("design"))
      ? "design"
      : "web";

  switch (imgType) {
    case "food":
      return { bg: "#ED7847", symbol: "15" };
    case "home":
      return { bg: "#9CD7BE", symbol: "⌂" };
    case "travel":
      return { bg: "#E7A997", symbol: "京都" };
    case "video":
      return { bg: "#FFB8D2", symbol: "▶" };
    case "design":
      return { bg: "#D0B7FF", symbol: "✦" };
    default:
      return { bg: "#9DC3E9", symbol: "↗" };
  }
}

/**
 * Renders the link's fetched thumbnail image with subtle loading shimmer and fade-in,
 * automatically resolving and warming a permanent local file cache on native
 * so expired Instagram/TikTok CDN URLs stay visible offline and long-term.
 */
export const LinkThumbnail = React.memo(function LinkThumbnail({
  image,
  tags = [],
  symbolSize = "md",
  style,
  children,
}: LinkThumbnailProps) {
  const [hasError, setHasError] = useState(false);
  const [cachedUri, setCachedUri] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const failedCacheRef = useRef(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const useNative = Platform.OS !== "web";

  useEffect(() => {
    let active = true;
    setHasError(false);
    setCachedUri(null);
    setIsLoaded(false);
    fadeAnim.setValue(0);
    failedCacheRef.current = false;

    if (
      Platform.OS === "web" ||
      !isImageUrl(image) ||
      image.trim().startsWith("data:image/")
    ) {
      return;
    }

    (async () => {
      const existing = await getCachedThumbnailUri(image);
      if (!active) return;
      if (existing) {
        setCachedUri(existing);
        return;
      }
      const downloaded = await cacheThumbnailLocally(image);
      if (active && downloaded) {
        setCachedUri(downloaded);
      }
    })();

    return () => {
      active = false;
    };
  }, [image, fadeAnim]);

  const activeUri = cachedUri || (isImageUrl(image) ? image : undefined);
  const showImage = Boolean(activeUri) && !hasError;
  const fallback = getVisualFallback(image, tags);

  useEffect(() => {
    if (!showImage || isLoaded) {
      shimmerAnim.stopAnimation();
      return;
    }

    shimmerAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 680,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: useNative,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 680,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: useNative,
        }),
      ])
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [showImage, isLoaded, shimmerAnim, useNative]);

  const handleImageLoad = () => {
    setIsLoaded(true);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: useNative,
    }).start();
  };

  const handleImageError = () => {
    setIsLoaded(false);
    fadeAnim.setValue(0);
    if (cachedUri && !failedCacheRef.current) {
      failedCacheRef.current = true;
      setCachedUri(null);
      deleteCachedThumbnail(image).catch(() => {});
      if (!isImageUrl(image)) {
        setHasError(true);
      }
      return;
    }
    setHasError(true);
  };

  const symbolStyle =
    symbolSize === "lg"
      ? styles.symbolLg
      : symbolSize === "sm"
      ? styles.symbolSm
      : styles.symbolMd;

  return (
    <View style={[styles.container, { backgroundColor: fallback.bg }, style]}>
      {(!showImage || !isLoaded) && (
        <Text style={[styles.symbolBase, symbolStyle]}>{fallback.symbol}</Text>
      )}

      {showImage && !isLoaded && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.shimmerOverlay,
            {
              opacity: shimmerAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.08, 0.34],
              }),
            },
          ]}
        />
      )}

      {showImage && activeUri ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fadeAnim }]}>
          <Image
            source={{ uri: activeUri }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            onLoad={handleImageLoad}
            onError={handleImageError}
          />
        </Animated.View>
      ) : null}

      {children}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
  },
  shimmerOverlay: {
    backgroundColor: "#FFFFFF",
  },
  symbolBase: {
    fontWeight: "900",
    color: "#FFFFFF",
    textShadowColor: "#000000",
    textShadowRadius: 0,
  },
  symbolSm: {
    fontSize: 32,
    textShadowOffset: { width: 2, height: 2 },
  },
  symbolMd: {
    fontSize: 42,
    textShadowOffset: { width: 2, height: 2 },
  },
  symbolLg: {
    fontSize: 56,
    textShadowOffset: { width: 3, height: 3 },
  },
});
