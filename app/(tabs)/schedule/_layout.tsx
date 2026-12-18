import { useMemo, useState } from 'react';
import { router, Stack } from 'expo-router';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import BlockPlanIcon from '@expo/material-symbols/calendar_clock.xml';
import CarIcon from '@expo/material-symbols/directions_car.xml';
import BottomSheet from '@/components/ui/BottomSheet';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { ThemedText } from '@/components/ui/ThemedText';
import RideMatchSheetContent from '@/components/schedule/RideMatchSheetContent';
import { useCourseContext } from '@/context/CourseContext';
import { RIDES_FEATURE_ENABLED } from '@/constants/FeatureFlags';
import {
  getNativeHeaderNavBarOptions,
  NAV_HEADER_TITLE_FONT_SIZE,
  NAV_HEADER_TITLE_FONT_WEIGHT,
  navBarOptions,
} from '@/constants/Navigation';
import { useThemeColor } from '@/hooks/useThemeColor';
import { useBlockPlan } from '@/hooks/useBlockPlan';

export default function ScheduleStackLayout() {
  const [carpoolOpen, setCarpoolOpen] = useState(false);
  const [courseSwitchOpen, setCourseSwitchOpen] = useState(false);
  const { selectedCourse, setSelectedCourse, previousCourses } =
    useCourseContext();
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({}, 'border');
  const tintColor = useThemeColor({}, 'tint');
  const isIos = Platform.OS === 'ios';

  // Only expose the entry point once a remote or cached plan is available.
  // Network, HTTP, and parsing errors must not suggest that a plan exists.
  const { data: blockPlan } = useBlockPlan(selectedCourse ?? undefined);
  const hasBlockPlan = blockPlan?.plan != null;

  const scheduleTitle = selectedCourse
    ? selectedCourse.toUpperCase()
    : 'Vorlesungsplan';

  const otherCourses = useMemo(
    () =>
      selectedCourse
        ? (previousCourses || []).filter(
            (c) => !!c && c.toUpperCase() !== scheduleTitle
          )
        : [],
    [previousCourses, scheduleTitle, selectedCourse]
  );

  // CourseContext updates previousCourses asynchronously after setting
  // selectedCourse, so prepend the active course explicitly.
  const savedCourses = useMemo(
    () => (selectedCourse ? [scheduleTitle, ...otherCourses] : []),
    [otherCourses, scheduleTitle, selectedCourse]
  );

  const handleChangeCourse = () => {
    if (selectedCourse) {
      setSelectedCourse(null);
    }
  };

  // Android uses a custom headerTitle trigger + BottomSheet because Android's
  // root Stack.Toolbar.Menu only renders an icon button without a text label.
  const courseSwitcher = (
    <TouchableOpacity
      onPress={() =>
        otherCourses.length ? setCourseSwitchOpen(true) : handleChangeCourse()
      }
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${scheduleTitle}, Kurs wechseln`}
      accessibilityHint="Öffnet den Kurswechsel"
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            color: tintColor,
            fontSize: NAV_HEADER_TITLE_FONT_SIZE,
            fontWeight: NAV_HEADER_TITLE_FONT_WEIGHT,
            marginRight: 6,
          }}
        >
          {scheduleTitle}
        </Text>
        <IconSymbol name="chevron.down" size={16} color={tintColor} />
      </View>
    </TouchableOpacity>
  );

  return (
    <>
      <Stack screenOptions={navBarOptions}>
        <Stack.Screen
          name="(sections)"
          options={{
            // On iOS the active course is rendered as a native leading toolbar
            // menu (uniform across iPhone, iPad, and folded iPhone Duo), so the
            // centered title is cleared to avoid showing the course twice.
            title: isIos && selectedCourse ? '' : scheduleTitle,
            headerTitle:
              selectedCourse && !isIos ? () => courseSwitcher : undefined,
          }}
        >
          {selectedCourse && isIos ? (
            <Stack.Toolbar placement="left">
              <Stack.Toolbar.Menu
                title="Kurs wechseln"
                tintColor={tintColor}
                style={{
                  fontSize: NAV_HEADER_TITLE_FONT_SIZE,
                  fontWeight: NAV_HEADER_TITLE_FONT_WEIGHT,
                }}
                accessibilityLabel={`${scheduleTitle}, Kurs wechseln`}
                accessibilityHint="Öffnet den Kurswechsel"
              >
                <Stack.Toolbar.Label>{scheduleTitle}</Stack.Toolbar.Label>
                <Stack.Toolbar.Menu inline>
                  {savedCourses.map((course) => (
                    <Stack.Toolbar.MenuAction
                      key={course}
                      isOn={course === scheduleTitle}
                      onPress={() => {
                        if (course !== scheduleTitle) {
                          setSelectedCourse(course);
                        }
                      }}
                    >
                      {course}
                    </Stack.Toolbar.MenuAction>
                  ))}
                </Stack.Toolbar.Menu>
                <Stack.Toolbar.MenuAction
                  icon="rectangle.stack"
                  onPress={handleChangeCourse}
                >
                  Anderen Kurs auswählen …
                </Stack.Toolbar.MenuAction>
              </Stack.Toolbar.Menu>
            </Stack.Toolbar>
          ) : null}
          {/* Native bar button items. iOS drops custom header views when it
              moves the header items into the side column of a folded iPhone
              Duo, which would hide these entry points. Android takes Material
              Symbols as image sources. */}
          {selectedCourse && (RIDES_FEATURE_ENABLED || hasBlockPlan) ? (
            <Stack.Toolbar placement="right">
              {RIDES_FEATURE_ENABLED ? (
                <Stack.Toolbar.Button
                  icon={Platform.OS === 'ios' ? 'car' : CarIcon}
                  tintColor={tintColor}
                  onPress={() => setCarpoolOpen(true)}
                  accessibilityLabel="Carpool öffnen"
                  accessibilityHint="Öffnet Carpool-Informationen"
                />
              ) : null}
              {hasBlockPlan ? (
                <Stack.Toolbar.Button
                  icon={
                    Platform.OS === 'ios'
                      ? 'calendar.badge.clock'
                      : BlockPlanIcon
                  }
                  tintColor={tintColor}
                  onPress={() => router.push('/schedule/block-plan')}
                  accessibilityLabel="Blockplan öffnen"
                  accessibilityHint="Zeigt Theorie- und Praxisphasen aller Semester"
                />
              ) : null}
            </Stack.Toolbar>
          ) : null}
        </Stack.Screen>
        <Stack.Screen
          name="block-plan"
          options={{ ...getNativeHeaderNavBarOptions(), title: 'Blockplan' }}
        />
      </Stack>
      {RIDES_FEATURE_ENABLED && (
        <BottomSheet
          visible={carpoolOpen}
          title="Mitfahr-Matches (nächste 5 Tage)"
          onClose={() => setCarpoolOpen(false)}
        >
          <RideMatchSheetContent myCourse={selectedCourse ?? ''} />
        </BottomSheet>
      )}
      {!isIos ? (
        <BottomSheet
          visible={courseSwitchOpen}
          title="Kurs wechseln"
          onClose={() => setCourseSwitchOpen(false)}
        >
          <View style={{ gap: 8 }}>
            {otherCourses.length === 0 ? (
              <ThemedText style={{ opacity: 0.7 }}>
                Kein weiterer gespeicherter Kurs.
              </ThemedText>
            ) : (
              otherCourses.map((course) => (
                <TouchableOpacity
                  key={course}
                  onPress={() => {
                    setCourseSwitchOpen(false);
                    setSelectedCourse(course);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Wechsel zu ${course}`}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <ThemedText style={{ fontWeight: '700' }}>
                    {course}
                  </ThemedText>
                  <IconSymbol
                    name="chevron.right"
                    size={16}
                    color={textColor}
                  />
                </TouchableOpacity>
              ))
            )}
            <TouchableOpacity
              onPress={() => {
                setCourseSwitchOpen(false);
                handleChangeCourse();
              }}
              accessibilityRole="button"
              accessibilityLabel="Anderen Kurs auswählen"
              style={{
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <IconSymbol name="rectangle.stack" size={16} color={textColor} />
              <ThemedText>Anderen Kurs auswählen …</ThemedText>
            </TouchableOpacity>
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}
