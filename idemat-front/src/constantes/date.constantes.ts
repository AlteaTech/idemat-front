import {MatDateFormats} from '@angular/material/core';

export const DATE_FORMATS_FR: MatDateFormats = {
  parse: {dateInput: null},
  display: {
    dateInput: {day: '2-digit', month: '2-digit', year: 'numeric'},
    monthYearLabel: {month: 'short', year: 'numeric'},
    dateA11yLabel: {day: 'numeric', month: 'long', year: 'numeric'},
    monthYearA11yLabel: {month: 'long', year: 'numeric'},
  },
};
