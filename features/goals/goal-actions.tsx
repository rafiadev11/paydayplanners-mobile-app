import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SavingsGoal } from "@features/planning/api";
import { SurfaceCard, SecondaryButton } from "@shared/ui/primitives";
import { theme } from "@shared/ui/theme";

export function GoalActions({
  goal,
  busy,
  onToggle,
  onDelete,
}: {
  goal: SavingsGoal;
  busy: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const insets = useSafeAreaInsets();
  const close = () => setConfirming(false);
  const active = goal.is_active;
  const toggleLabel = active ? "Pause goal" : "Resume goal";
  return (
    <>
      <SurfaceCard>
        {!goal.is_completed && (
          <>
            <View style={styles.heading}>
              <Text style={styles.title}>Payday plan</Text>
              <Text style={[styles.badge, !active && styles.paused]}>
                {active ? "Active" : "Paused"}
              </Text>
            </View>
            <Text style={styles.body}>
              {active
                ? "Pause planned savings anytime. Your progress and history stay intact."
                : "Payday planning is paused. You can still add savings manually."}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={toggleLabel}
              disabled={busy}
              onPress={onToggle}
              style={({ pressed }) => [
                styles.action,
                styles.toggle,
                (pressed || busy) && styles.dim,
              ]}
            >
              <MaterialCommunityIcons
                name={active ? "pause" : "play"}
                color={theme.colors.primaryStrong}
                size={21}
              />
              <Text style={styles.toggleText}>{toggleLabel}</Text>
            </Pressable>
            <View style={styles.line} />
          </>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete goal"
          disabled={busy}
          onPress={() => setConfirming(true)}
          style={({ pressed }) => [
            styles.action,
            (pressed || busy) && styles.dim,
          ]}
        >
          <MaterialCommunityIcons
            name="trash-can-outline"
            size={20}
            color={red}
          />
          <Text style={styles.deleteText}>Delete goal</Text>
        </Pressable>
      </SurfaceCard>
      <Modal
        transparent
        animationType="fade"
        visible={confirming}
        onRequestClose={close}
      >
        <View style={[styles.overlay, { paddingTop: insets.top }]}>
          <Pressable
            accessible={false}
            style={StyleSheet.absoluteFill}
            onPress={close}
          />
          <View accessibilityViewIsModal style={styles.sheet}>
            <ScrollView
              bounces={false}
              contentContainerStyle={[
                styles.sheetBody,
                { paddingBottom: Math.max(insets.bottom, 24) },
              ]}
            >
              <View style={styles.warning}>
                <MaterialCommunityIcons
                  name="alert-outline"
                  size={21}
                  color={red}
                />
                <Text style={styles.deleteText}>Permanent data loss</Text>
              </View>
              <Text accessibilityRole="header" style={styles.question}>
                Delete “{goal.name}”?
              </Text>
              <Text style={styles.body}>
                You’ll permanently lose this goal, its recorded progress and all
                contribution history.{" "}
                <Text style={styles.bold}>This can’t be undone.</Text> Your
                money stays in your accounts.
              </Text>
              <SecondaryButton label="Keep goal" onPress={close} />
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  close();
                  onDelete();
                }}
                style={({ pressed }) => [
                  styles.action,
                  styles.confirm,
                  pressed && styles.dim,
                ]}
              >
                <Text style={styles.confirmText}>Delete permanently</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
const red = "#A73530";
const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { ...theme.typography.cardTitle, color: theme.colors.ink },
  badge: {
    color: theme.colors.primaryStrong,
    backgroundColor: theme.colors.primarySoft,
    fontSize: 13,
    fontWeight: "700",
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 18,
    overflow: "hidden",
  },
  paused: { backgroundColor: theme.colors.warningSoft, color: "#805012" },
  body: { ...theme.typography.body, color: theme.colors.inkMuted },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 16,
    padding: 10,
  },
  toggle: { backgroundColor: theme.colors.primarySoft },
  toggleText: {
    ...theme.typography.bodyStrong,
    color: theme.colors.primaryStrong,
    flexShrink: 1,
  },
  deleteText: { ...theme.typography.bodyStrong, color: red, flexShrink: 1 },
  dim: { opacity: 0.6 },
  line: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border,
  },
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: theme.colors.overlay,
  },
  sheet: {
    flexShrink: 1,
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: "hidden",
  },
  sheetBody: { padding: 24, gap: 14 },
  warning: { flexDirection: "row", alignItems: "center", gap: 8 },
  question: {
    ...theme.typography.title,
    fontSize: 24,
    color: theme.colors.ink,
  },
  bold: { fontWeight: "700" },
  confirm: { backgroundColor: red },
  confirmText: { ...theme.typography.bodyStrong, color: theme.colors.white },
});
