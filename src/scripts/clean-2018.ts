
import { file } from 'bun';

const cleanString = (str: string) => {
  if (typeof str !== 'string') {
    return str;
  }
  let cleaned = str.replace(/\n/g, '').replace(/&nbsp;/g, ' ').replace(/\u00a0/g, ' ');
  let result = '';
  let inBrackets = false;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '[') {
      inBrackets = true;
    } else if (cleaned[i] === ']') {
      inBrackets = false;
    } else if (!inBrackets) {
      result += cleaned[i];
    }
  }
  return result.trim();
};

const toCamelCase = (str: string) => {
  return str.replace(/[^a-zA-Z0-9]+(.)?/g, (match, chr) => chr ? chr.toUpperCase() : '').replace(/^./, (match) => match.toLowerCase());
};

const isObject = (value: any): value is Record<string, any> => {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
};

const cleanObject = (obj: Record<string, any>): Record<string, any> => {
  const newObj: Record<string, any> = {};
  const dateAndTime = obj['Date and time (UTC)']
  if (dateAndTime && Array.isArray(dateAndTime)) {
    newObj['dateTimeUtc'] = new Date(cleanString(dateAndTime[0]));
    if (dateAndTime.length > 1) {
      newObj['description'] = cleanString(dateAndTime[1]);
    }
  }

  for (const key in obj) {
    if (key !== 'Date and time (UTC)') {
      const cleanedKey = toCamelCase(cleanString(key));
      if (cleanedKey === 'hideFlightNo') {
        newObj['flightNo'] = obj[key];
      } else {
        const value = obj[key];
        if (typeof value === 'string') {
          newObj[cleanedKey] = cleanString(value);
        } else if (Array.isArray(value)) {
          newObj[cleanedKey] = value.map(cleanString);
        } else {
          newObj[cleanedKey] = value;
        }
      }
    }
  }

  return newObj;
};

const filePath = 'data/2018.parsed.json';
const fileContent = await file(filePath).text();
const data = JSON.parse(fileContent);

const cleanedData = data.map(cleanObject);

const outputFilePath = 'data/2018.cleaned.json';
await Bun.write(outputFilePath, JSON.stringify(cleanedData, null, 2));

console.log('Cleaned data written to data/2018.cleaned.json');
