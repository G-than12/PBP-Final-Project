import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image, StyleSheet, StyleProp, ViewStyle, Platform } from "react-native";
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
      : "web";

  switch (imgType) {
    case "food":
      return { bg: "#ED7847", symbol: "15" };
    case "home":
      return { bg: "#9CD7BE", symbol: "⌂" };
    case "travel":
      return { bg: "#E7A997", symbol: "京都" };
    default:
      return { bg: "#9DC3E9", symbol: "↗" };
  }
}

/**
 * Renders the link's fetched thumbnail image when `image` is a valid URL,
 * automatically resolving and warming a permanent local file cache on native
 * so expired Instagram/TikTok CDN URLs stay visible offline and long-term.
 */
export function LinkThumbnail({
  image,
  tags = [],
  symbolSize = "md",
  style,
  children,
}: LinkThumbnailProps) {
  const [hasError, setHasError] = useState(false);
  const [cachedUri, setCachedUri] = useState<string | null>(null);
  const failedCacheRef = useRef(false);

  useEffect(() => {
    let active = true;
    setHasError(false);
    setCachedUri(null);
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
  }, [image]);

  const activeUri = cachedUri || (isImageUrl(image) ? image : undefined);
  const showImage = Boolean(activeUri) && !hasError;
  const fallback = getVisualFallback(image, tags);

  const handleImageError = () => {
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
      {showImage && activeUri ? (
        <Image
          source={{ uri: activeUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={handleImageError}
        />
      ) : (
        <Text style={[styles.symbolBase, symbolStyle]}>{fallback.symbol}</Text>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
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
    fontSize: 92,
    textShadowOffset: { width: 4, height: 4 },
  },
});
