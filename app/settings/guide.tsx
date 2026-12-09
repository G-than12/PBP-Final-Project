import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import {
  Share2,
  Copy,
  FolderPlus,
  Compass,
} from "lucide-react-native";
import { useSimpanInStore } from "../../src/store/useSimpanInStore";
import { THEME_LIGHT, THEME_DARK } from "../../src/constants/theme";
import { NeoCard } from "../../src/components/ui/NeoCard";
import { NeoButton } from "../../src/components/ui/NeoButton";
import { NeoHeader } from "../../src/components/ui/NeoHeader";
import { SaveLinkSheet } from "../../src/components/sheets/SaveLinkSheet";
import { CollectionFormSheet } from "../../src/components/sheets/CollectionFormSheet";
import { ScreenEntrance } from "../../src/components/ui/ScreenEntrance";
import {
  SettingsSection,
  settingsSharedStyles,
} from "../../src/components/settings/SettingsShared";
import { safeBack } from "../../src/utils/navigation";
import { notifyLinkSavedToast } from "../../src/utils/feedbackActions";

const TUTORIAL_STEPS = [
  {
    step: "1",
    badgeColor: "#F7CB54",
    title: "Temukan Konten Favorit",
    description:
      "Buka aplikasi media sosial apa pun seperti Instagram Reels, TikTok, Threads, Pinterest, Twitter/X, YouTube, atau peramban Chrome.",
    icon: Compass,
  },
  {
    step: "2",
    badgeColor: "#FF8C79",
    title: "Ketuk Bagikan (Share)",
    description:
      "Cari ikon Bagikan di Instagram, TikTok, Threads, X, atau browser pilihanmu.",
    icon: Share2,
  },
  {
    step: "3",
    badgeColor: "#8FC9FF",
    title: "Pilih SimpanIn atau Salin Link",
    description:
      "Pilih SimpanIn langsung dari menu Bagikan, atau salin linknya—SimpanIn akan mendeteksi link dari papan klip begitu kamu buka.",
    icon: Copy,
  },
  {
    step: "4",
    badgeColor: "#A6E3D1",
    title: "Pilih Koleksi & Kembali",
    description:
      "Taruh di koleksi tujuan atau subkoleksi, lalu kembali ke aplikasi asal dalam satu ketukan.",
    icon: FolderPlus,
  },
];

export default function GuideScreen() {
  const router = useRouter();

  const isDark = useSimpanInStore((state) => state.settings.darkMode);
  const theme = isDark ? THEME_DARK : THEME_LIGHT;

  const collections = useSimpanInStore((state) => state.collections);
  const addLink = useSimpanInStore((state) => state.addLink);
  const addCollection = useSimpanInStore((state) => state.addCollection);

  const [showSimulateSheet, setShowSimulateSheet] = useState(false);
  const [showCreateCollection, setShowCreateCollection] = useState(false);
  const [defaultColIdForSave, setDefaultColIdForSave] = useState<string | undefined>(undefined);
  const reopenSaveAfterCreateRef = useRef(false);
  const sheetTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleSheetTransition = (fn: () => void) => {
    if (sheetTransitionTimerRef.current) {
      clearTimeout(sheetTransitionTimerRef.current);
    }
    sheetTransitionTimerRef.current = setTimeout(() => {
      sheetTransitionTimerRef.current = null;
      fn();
    }, 200);
  };

  useEffect(() => {
    return () => {
      if (sheetTransitionTimerRef.current) {
        clearTimeout(sheetTransitionTimerRef.current);
      }
    };
  }, []);

  return (
    <SafeAreaView
      edges={["top"]}
      style={[settingsSharedStyles.container, { backgroundColor: theme.background }]}
    >
      <ScreenEntrance>
        <NeoHeader
          title="Panduan Simpan Link"
          onBack={() => safeBack(router, "/settings")}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={settingsSharedStyles.scrollContent}
        >
          <SettingsSection title="4 LANGKAH MUDAH" theme={theme}>
            {TUTORIAL_STEPS.map((item) => {
              const IconComp = item.icon;
              return (
                <NeoCard
                  key={item.step}
                  color={theme.card}
                  style={styles.stepCard}
                >
                  <View style={styles.stepRow}>
                    <View
                      style={[
                        styles.stepBadge,
                        { backgroundColor: item.badgeColor },
                      ]}
                    >
                      <Text style={styles.stepBadgeNumber}>{item.step}</Text>
                    </View>
                    <View style={styles.stepTextCol}>
                      <View style={styles.stepTitleRow}>
                        <Text style={[styles.stepTitle, { color: theme.text }]}>
                          {item.title}
                        </Text>
                        <IconComp size={18} color={theme.text} />
                      </View>
                      <Text
                        style={[styles.stepDesc, { color: theme.textMuted }]}
                      >
                        {item.description}
                      </Text>
                    </View>
                  </View>
                </NeoCard>
              );
            })}
          </SettingsSection>

          <SettingsSection title="COBA LANGSUNG" theme={theme}>
            <NeoCard color={theme.card} style={settingsSharedStyles.cardBox}>
              <Text style={[styles.simTitle, { color: theme.text }]}>
                Coba simpan tautan sekarang
              </Text>
              <Text style={[styles.simSub, { color: theme.textMuted }]}>
                Buka form simpan untuk menempel tautan, memilih folder, dan memasang pengingat.
              </Text>
              <View style={styles.simBtnWrapper}>
                <NeoButton
                  variant="yellow"
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowSimulateSheet(true);
                  }}
                  icon={<FolderPlus size={18} color="#000000" />}
                >
                  Buka Form Simpan Tautan
                </NeoButton>
              </View>
            </NeoCard>
          </SettingsSection>
        </ScrollView>
      </ScreenEntrance>

      <SaveLinkSheet
        visible={showSimulateSheet}
        collections={collections}
        defaultCollectionId={defaultColIdForSave}
        onClose={() => {
          reopenSaveAfterCreateRef.current = false;
          setDefaultColIdForSave(undefined);
          setShowSimulateSheet(false);
        }}
        onSave={(data) => {
          reopenSaveAfterCreateRef.current = false;
          const saved = addLink(data);
          setShowSimulateSheet(false);
          setDefaultColIdForSave(undefined);
          const targetColName =
            collections.find((c) => c.id === saved.collectionId)?.name || "Utama";
          notifyLinkSavedToast(targetColName, () =>
            router.push(`/link/${saved.id}`)
          );
          return saved;
        }}
        onRequestCreateCollection={() => {
          reopenSaveAfterCreateRef.current = true;
          setShowSimulateSheet(false);
          scheduleSheetTransition(() => setShowCreateCollection(true));
        }}
      />

      <CollectionFormSheet
        visible={showCreateCollection}
        existingCollections={collections}
        onClose={() => {
          setShowCreateCollection(false);
          if (reopenSaveAfterCreateRef.current) {
            reopenSaveAfterCreateRef.current = false;
            scheduleSheetTransition(() => setShowSimulateSheet(true));
          }
        }}
        onSave={(data) => {
          const created = addCollection(data);
          setShowCreateCollection(false);
          if (reopenSaveAfterCreateRef.current) {
            reopenSaveAfterCreateRef.current = false;
            setDefaultColIdForSave(created.id);
            scheduleSheetTransition(() => setShowSimulateSheet(true));
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  stepCard: {
    padding: 14,
    marginBottom: 10,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  stepBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  stepBadgeNumber: {
    fontSize: 16,
    fontWeight: "900",
    color: "#000000",
  },
  stepTextCol: {
    flex: 1,
  },
  stepTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  stepDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  simTitle: {
    fontSize: 15,
    fontWeight: "800",
  },
  simSub: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  simBtnWrapper: {
    marginTop: 14,
  },
});
