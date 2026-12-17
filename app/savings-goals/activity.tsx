import { randomUUID } from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useCallback, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  deleteSavingsGoal,
  setSavingsGoalActive,
  fetchDashboard,
  fetchSavingsGoal,
  fetchSavingsContributions,
  recordSavingsContribution,
  undoSavingsContribution,
  type SavingsGoal,
  type SavingsContribution,
} from "@features/planning/api";
import {
  savingsPaydays,
  mergeContributionPage,
} from "@features/goals/savings-paydays";
import { GoalActions } from "@features/goals/goal-actions";
import { GoalProgressBlock } from "@features/goals/goal-progress";
import { createHistoryPagination } from "@features/goals/history-pagination";
import { getApiErrorMessage } from "@shared/lib/api-error";
import {
  formatCurrencyPrecise,
  formatDate,
  parseCurrencyInput,
} from "@shared/lib/format";
import { todayInAppTimezone } from "@shared/lib/timezone";
import { DatePickerField } from "@shared/ui/date-picker-field";
import {
  CurrencyField,
  Field,
  LoadingState,
  ErrorState,
  PrimaryButton,
  SecondaryButton,
  SurfaceCard,
  SectionTitle,
} from "@shared/ui/primitives";
import { theme } from "@shared/ui/theme";

type Planned = NonNullable<SavingsGoal["contributions"]>[number];
export default function SavingsActivityScreen() {
  const { id, add } = useLocalSearchParams<{ id: string; add?: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [history, setHistory] = useState<SavingsContribution[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const historyLoading = useRef(false);
  const historyPagination = useRef(createHistoryPagination());
  const [visiblePaydays, setVisiblePaydays] = useState(6);
  const [planned, setPlanned] = useState<Planned[]>([]);
  const [form, setForm] = useState<{
    paycheck?: Planned;
    requestId: string;
  } | null>(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInAppTimezone());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const autoOpened = useRef(false);
  const openForm = useCallback((paycheck?: Planned) => {
    setAmount(paycheck?.amount ?? "");
    setDate(todayInAppTimezone());
    setNote("");
    setError(null);
    setNotice("");
    setForm({ paycheck, requestId: randomUUID() });
  }, []);
  const load = useCallback(async () => {
    const generation = historyPagination.current.restart();
    setHistoryCursor(null);
    try {
      const [nextGoal, entries, dashboard] = await Promise.all([
        fetchSavingsGoal(id),
        fetchSavingsContributions(id),
        fetchDashboard().catch(() => null),
      ]);
      if (!historyPagination.current.commit(generation, entries.nextCursor))
        return;
      setGoal(nextGoal);
      setHistoryCursor(entries.nextCursor);
      setHistory(entries.entries);
      setPlanned(
        savingsPaydays(
          entries.recentPaychecks,
          nextGoal.is_active
            ? (dashboard?.savings_goals.find((g) => String(g.id) === id)
                ?.contributions ?? [])
            : [],
          entries.entries,
        ),
      );
      setError(
        dashboard
          ? null
          : "Payday plans could not load. You can still record extra savings; reopen this screen to retry.",
      );
      if (add && !autoOpened.current) {
        autoOpened.current = true;
        openForm();
      }
    } catch (e) {
      if (historyPagination.current.isCurrent(generation))
        setError(getApiErrorMessage(e));
    }
  }, [id, add, openForm]);
  const loadMoreHistory = async () => {
    if (historyLoading.current || busy) return;
    const request = historyPagination.current.nextPage();
    if (!request) return;
    historyLoading.current = true;
    setLoadingHistory(true);
    const { generation, cursor } = request;
    try {
      const page = await fetchSavingsContributions(id, cursor);
      if (!historyPagination.current.commit(generation, page.nextCursor))
        return;
      setHistory((current) => mergeContributionPage(current, page.entries));
      setHistoryCursor(page.nextCursor);
    } catch (e) {
      if (historyPagination.current.isCurrent(generation))
        setError(getApiErrorMessage(e));
    } finally {
      historyLoading.current = false;
      setLoadingHistory(false);
    }
  };
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        historyPagination.current.restart();
      };
    }, [load]),
  );
  const save = async () => {
    if (!form || locked.current) return;
    const value = parseCurrencyInput(amount, 0.01);
    if (!value || !date || date > todayInAppTimezone()) {
      setError(
        "Enter an amount greater than zero and a date no later than today.",
      );
      return;
    }
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      const updated = await recordSavingsContribution(id, {
        request_id: form.requestId,
        amount: value,
        saved_on: date,
        note: note.trim() || undefined,
        paycheck_occurrence_id: form.paycheck?.paycheck_occurrence_id,
      });
      setGoal(updated);
      setForm(null);
      setNotice(
        `${formatCurrencyPrecise(value)} recorded. ${updated.is_completed ? "Goal reached!" : `${formatCurrencyPrecise(updated.saved_amount)} saved in total.`}`,
      );
      await load();
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const undo = async (entry: SavingsContribution) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      setGoal(await undoSavingsContribution(id, entry.id));
      setNotice("Savings entry undone.");
      await load();
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const manage = async (action: "toggle" | "delete") => {
    if (!goal || locked.current || String(goal.id) !== id) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      if (action === "delete") {
        await deleteSavingsGoal(goal.id);
        historyPagination.current.restart();
        if (!navigation.isFocused()) return;
        if (router.canGoBack()) router.back();
        else router.replace("/money?tab=goals");
        return;
      }
      const updated = await setSavingsGoalActive(goal.id, !goal.is_active);
      setGoal(updated);
      await load();
    } catch (e) {
      const message = getApiErrorMessage(e);
      setError(
        message === "Network Error"
          ? "Couldn’t confirm the change. Check your connection and reopen the goal to see its latest status."
          : message,
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  if (!goal)
    return error ? (
      <ErrorState
        title="Savings unavailable"
        body={error}
        onRetry={() => void load()}
      />
    ) : (
      <LoadingState label="Loading savings" />
    );
  const outstanding = planned.filter(
    (p) =>
      !history.some(
        (h) =>
          String(h.paycheck_occurrence_id) === String(p.paycheck_occurrence_id),
      ),
  );
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <SurfaceCard>
          <GoalProgressBlock goal={goal} context={{}} />
          <Text style={styles.body}>
            Record money you have set aside. This does not transfer money
            between accounts.
          </Text>
          {!form && (
            <PrimaryButton
              label="Add savings"
              icon="plus"
              disabled={busy}
              onPress={() => openForm()}
            />
          )}
          <SecondaryButton
            label="Edit goal"
            disabled={busy}
            onPress={() => router.push(`/savings-goals/${id}`)}
          />
        </SurfaceCard>
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={styles.success}>
            {notice}
          </Text>
        )}
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        {!form && (
          <GoalActions
            key={goal.id}
            goal={goal}
            busy={busy}
            onToggle={() => void manage("toggle")}
            onDelete={() => void manage("delete")}
          />
        )}
        {form ? (
          <SurfaceCard>
            <SectionTitle
              title={
                form.paycheck ? "Mark payday savings as saved" : "Add savings"
              }
              subtitle={
                form.paycheck
                  ? `From your ${formatDate(form.paycheck.occurrence_date)} paycheck. Adjust the amount if needed.`
                  : "Extra money you have already saved toward this goal."
              }
            />
            <CurrencyField
              label="Amount saved"
              value={amount}
              onChangeText={setAmount}
              placeholder="$0.00"
            />
            <DatePickerField
              label="Date saved"
              maximumDate={todayInAppTimezone()}
              value={date}
              onChange={setDate}
            />
            <Field
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              maxLength={255}
              placeholder="Gift, bonus, or a little extra"
            />
            <PrimaryButton
              label={busy ? "Recording…" : "Record savings"}
              disabled={busy}
              onPress={() => void save()}
            />
            <SecondaryButton
              label="Cancel"
              disabled={busy}
              onPress={() => {
                setForm(null);
                setError(null);
              }}
            />
          </SurfaceCard>
        ) : goal.is_active || outstanding.length > 0 ? (
          <SurfaceCard>
            <SectionTitle
              title="Payday savings"
              subtitle="Includes recent paydays from the last three months. Amounts count toward your goal only after you mark them saved."
            />
            {outstanding.slice(0, visiblePaydays).map((p) => (
              <View key={String(p.paycheck_occurrence_id)} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.label}>
                    {p.amount
                      ? formatCurrencyPrecise(p.amount)
                      : "Enter amount saved"}
                  </Text>
                  <Text style={styles.body}>
                    {formatDate(p.occurrence_date)} paycheck ·{" "}
                    {p.occurrence_date < todayInAppTimezone()
                      ? "Not recorded"
                      : "Planned"}
                  </Text>
                </View>
                <SecondaryButton
                  label="Mark saved"
                  disabled={busy}
                  onPress={() => openForm(p)}
                />
              </View>
            ))}
            {outstanding.length > visiblePaydays && (
              <SecondaryButton
                label="Show more paydays"
                onPress={() => setVisiblePaydays((count) => count + 6)}
              />
            )}
            {!outstanding.length && (
              <Text style={styles.body}>
                {goal.is_completed
                  ? "You have reached your goal."
                  : "No payday savings planned in this window. You can still add savings above."}
              </Text>
            )}
          </SurfaceCard>
        ) : null}
        <SurfaceCard>
          <SectionTitle
            title="Savings history"
            subtitle="Recorded contributions, most recent first."
          />
          {!history.length && (
            <Text style={styles.body}>
              Your first contribution will appear here. Any starting balance is
              already included in your total.
            </Text>
          )}
          {history.map((entry) => (
            <View key={entry.id} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.label}>
                  +{formatCurrencyPrecise(entry.amount)}
                </Text>
                <Text style={styles.body}>
                  {formatDate(entry.saved_on.slice(0, 10))} ·{" "}
                  {entry.paycheck_occurrence_id
                    ? "Payday savings"
                    : "Extra savings"}
                </Text>
                {!!entry.note && <Text style={styles.body}>{entry.note}</Text>}
              </View>
              <SecondaryButton
                label="Undo"
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    "Undo savings entry?",
                    `${formatCurrencyPrecise(entry.amount)} will be removed from your recorded total. No money will be moved.`,
                    [
                      { text: "Keep entry", style: "cancel" },
                      {
                        text: "Undo entry",
                        style: "destructive",
                        onPress: () => void undo(entry),
                      },
                    ],
                  )
                }
              />
            </View>
          ))}
          {historyCursor && (
            <SecondaryButton
              label={loadingHistory ? "Loading history…" : "Show more history"}
              disabled={busy || loadingHistory}
              onPress={() => void loadMoreHistory()}
            />
          )}
        </SurfaceCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: {
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    paddingBottom: 72,
  },
  body: { color: theme.colors.muted, fontSize: 15, lineHeight: 22 },
  label: { color: theme.colors.ink, fontSize: 18, fontWeight: "700" },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  rowText: { flex: 1, minWidth: 160, gap: 4 },
  error: { color: theme.colors.danger, fontSize: 15 },
  success: {
    color: theme.colors.primaryStrong,
    fontSize: 16,
    fontWeight: "600",
  },
});
