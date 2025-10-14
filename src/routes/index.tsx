import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { createFileRoute } from '@tanstack/react-router';
import dayjs from 'dayjs';
import dayOfYear from 'dayjs/plugin/dayOfYear';
import isoWeek from 'dayjs/plugin/isoWeek';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import allLaunches from '../../data/all-launches.json';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(dayOfYear);
dayjs.extend(isoWeek);


export const Route = createFileRoute('/')({
  component: Launches,
});

// Process launch data by calendar date (month/day across all years)
// Note: dayjs.tz() automatically handles daylight saving time conversions
const launchesByCalendarDate: { [key: string]: { count: number; payloads: string[]; years: number[] } } = {};

allLaunches.forEach((launch) => {
  const launchDateUtc = dayjs.utc(launch.dateTimeUtc);

  // Convert to appropriate timezone based on launch site
  // dayjs.tz() automatically handles DST transitions
  let launchDate;
  if (launch.launchsite.includes('SLC-4E')) {
    // Vandenberg Space Force Base, California - Pacific Time (automatically handles PST/PDT)
    launchDate = launchDateUtc.tz('America/Los_Angeles');
  } else {
    // Cape Canaveral/Kennedy Space Center, Florida - Eastern Time (automatically handles EST/EDT)
    launchDate = launchDateUtc.tz('America/New_York');
  }

  // Group by month and day (ignoring year) - using local date
  // This ensures we capture the correct calendar date in the launch site's timezone
  const monthDayKey = `${launchDate.month()}-${launchDate.date()}`;

  if (!launchesByCalendarDate[monthDayKey]) {
    launchesByCalendarDate[monthDayKey] = { count: 0, payloads: [], years: [] };
  }

  launchesByCalendarDate[monthDayKey].count++;
  if (Array.isArray(launch.payload)) {
    launchesByCalendarDate[monthDayKey].payloads.push(...launch.payload);
  } else {
    launchesByCalendarDate[monthDayKey].payloads.push(launch.payload);
  }
  launchesByCalendarDate[monthDayKey].years.push(launchDate.year());
});

// Prepare data for bar chart (frequency distribution of launch counts)
// Calculate total possible dates accounting for leap years in the dataset
const yearsInData = [...new Set(allLaunches.map(launch => {
  const launchDateUtc = dayjs.utc(launch.dateTimeUtc);
  let launchDate;
  if (launch.launchsite.includes('SLC-4E')) {
    launchDate = launchDateUtc.tz('America/Los_Angeles');
  } else {
    launchDate = launchDateUtc.tz('America/New_York');
  }
  return launchDate.year();
}))];

const hasLeapYear = yearsInData.some(year => {
  // Check if any year in the dataset is a leap year
  return (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
});

const totalPossibleDates = hasLeapYear ? 366 : 365;

// Check if our dataset contains February 29th launches (from leap years)
const hasFeb29Data = Object.keys(launchesByCalendarDate).some(key => key === '1-29');
const datesWithLaunches = Object.keys(launchesByCalendarDate).length;
const datesWithZeroLaunches = totalPossibleDates - datesWithLaunches;

const launchCountDistribution = [
  { count: '0', days: datesWithZeroLaunches },
  ...Array.from({ length: 8 }, (_, i) => {
    const count = i + 1;
    const frequency = Object.values(launchesByCalendarDate).filter(data => {
      if (count === 8) {
        // 8+ launches (group all 8 and above together)
        return data.count >= 8;
      }
      return data.count === count;
    }).length;

    return {
      count: count === 8 ? '8+' : count.toString(),
      days: frequency
    };
  })
];

// Component to render the calendar
function Launches() {
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  const getColor = (count: number) => {
    if (count === 0) return 'bg-gray-200 hover:bg-gray-300';
    if (count === 1) return 'bg-green-200 hover:bg-green-300';
    if (count === 2) return 'bg-green-300 hover:bg-green-400';
    if (count === 3) return 'bg-green-400 hover:bg-green-500';
    if (count === 4) return 'bg-green-500 hover:bg-green-600';
    if (count === 5) return 'bg-green-600 hover:bg-green-700';
    if (count === 6) return 'bg-green-700 hover:bg-green-800';
    return 'bg-green-800 hover:bg-green-900';
  };

  const getTooltipContent = (month: number, day: number) => {
    const monthDayKey = `${month}-${day}`;
    const dayData = launchesByCalendarDate[monthDayKey];

    if (!dayData || dayData.count === 0) {
      const date = dayjs().month(month).date(day);
      return `${date.format('MMM D')}\nNo launches across all years`;
    }

    const uniqueYears = [...new Set(dayData.years)].sort();

    // Group missions by year and count occurrences
    const missionsByYear: { [year: number]: { [mission: string]: number } } = {};
    dayData.years.forEach((year, index) => {
      const mission = dayData.payloads[index];
      if (!missionsByYear[year]) {
        missionsByYear[year] = {};
      }
      missionsByYear[year][mission] = (missionsByYear[year][mission] || 0) + 1;
    });

    // Format missions with year prefix and counts
    const formattedMissions: string[] = [];
    Object.entries(missionsByYear).forEach(([year, missions]) => {
      Object.entries(missions).forEach(([mission, count]) => {
        const countText = count > 1 ? ` (x${count})` : '';
        formattedMissions.push(`${year}: ${mission}${countText}`);
      });
    });

    return `${monthNames[month]} ${day}\n${dayData.count} launches across ${uniqueYears.length} years\n\nYears: ${uniqueYears.join(', ')}\n\n${formattedMissions.join('\n')}`;
  };

  // Generate calendar data for each month
  const generateMonthData = (month: number) => {
    // Use correct number of days: 29 for February if we have Feb 29 data, otherwise use dayjs calculation
    const daysInMonth = (month === 1 && hasFeb29Data) ? 29 : dayjs().month(month).daysInMonth();
    const monthData = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const monthDayKey = `${month}-${day}`;
      const dayData = launchesByCalendarDate[monthDayKey];

      monthData.push({
        day,
        count: dayData?.count || 0,
        payloads: dayData?.payloads || [],
        years: dayData?.years || []
      });
    }

    return monthData;
  };

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold text-gray-800 mb-6">SpaceX Falcon 9 Launches by Calendar Date</h1>
        <p className="text-gray-600 mb-6">Showing launch frequency for each calendar date across all years in the dataset</p>

        {/* Legend */}
        <div className="flex items-center mb-6 text-sm text-gray-600">
          <span className="mr-2">Fewer</span>
          <div className="flex mx-2 space-x-1">
            <div className="w-3 h-3 bg-gray-200 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-200 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-300 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-400 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-500 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-600 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-700 rounded-sm"></div>
            <div className="w-3 h-3 bg-green-800 rounded-sm"></div>
          </div>
          <span className="ml-2">More</span>
        </div>

        <TooltipProvider>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {monthNames.map((monthName, monthIndex) => {
              const monthData = generateMonthData(monthIndex);
              // Use correct number of days: 29 for February if we have Feb 29 data, otherwise use dayjs calculation
              const actualDaysInMonth = (monthIndex === 1 && hasFeb29Data) ? 29 : dayjs().month(monthIndex).daysInMonth();

              return (
                <div key={monthName} className="bg-white rounded-lg p-4 shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-800 mb-3 text-center">{monthName}</h3>

                  {/* Month grid */}
                  <div className="grid grid-cols-7 gap-1">
                    {monthData.slice(0, actualDaysInMonth).map((dayData) => (
                      <Tooltip key={`${monthIndex}-${dayData.day}`}>
                        <TooltipTrigger asChild>
                          <div
                            className={`w-6 h-6 rounded-sm cursor-pointer transition-colors ${getColor(dayData.count)} flex items-center justify-center text-xs font-medium`}
                            title={`${monthName} ${dayData.day}: ${dayData.count} launches`}
                          >
                            {dayData.count > 0 ? dayData.count : ''}
                          </div>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-sm p-3">
                          <div className="text-sm">
                            <p className="whitespace-pre-line font-medium">
                              {getTooltipContent(monthIndex, dayData.day)}
                            </p>
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    ))}

                    {/* Empty cells for months with fewer than 31 days */}
                    {Array.from({ length: 31 - actualDaysInMonth }).map((_, index) => (
                      <div key={`empty-${index}`} className="w-6 h-6"></div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </TooltipProvider>

        {/* Bar Chart - Launch Count Distribution */}
        <div className="mt-8 bg-white rounded-lg p-6 shadow-sm">
          <h3 className="text-xl font-semibold text-gray-800 mb-4">Launch Count Distribution</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={launchCountDistribution} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="count"
                  label={{ value: 'Number of Launches', position: 'insideBottom', offset: -5 }}
                />
                <YAxis
                  label={{ value: 'Number of Days', angle: -90, position: 'insideLeft' }}
                />
                <Bar
                  dataKey="days"
                  fill="#22c55e"
                  name="Days"
                >
                  <LabelList dataKey="days" position="top" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
