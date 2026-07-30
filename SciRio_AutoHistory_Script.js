/**
 * SciRio CRM Dashboard — Auto History Script (Fixed)
 */

function getMondayDate() {
  var today = new Date();
  var day   = today.getDay();
  var diff  = (day === 0) ? -6 : 1 - day;
  today.setDate(today.getDate() + diff);
  today.setHours(0, 0, 0, 0);
  return today;
}

function weekAlreadySaved(histSheet, monday) {
  var lastRow = histSheet.getLastRow();
  if (lastRow < 2) return false;

  var dates = histSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < dates.length; i++) {
    try {
      var cell = dates[i][0];
      if (!cell) continue;
      var d = new Date(cell);
      if (isNaN(d.getTime())) continue;
      d.setHours(0, 0, 0, 0);
      var m = new Date(monday);
      m.setHours(0, 0, 0, 0);
      if (d.getTime() === m.getTime()) return true;
    } catch (e) {
      continue;
    }
  }
  return false;
}

function autoSaveHistory() {
  var ss     = SpreadsheetApp.getActiveSpreadsheet();
  var monday = getMondayDate();

  // ── Save KPI History ──
  try {
    var kpiSheet  = ss.getSheetByName('KPIs');
    var histSheet = ss.getSheetByName('KPIHistory');

    if (!kpiSheet)  { Logger.log('❌ KPIs tab not found');       }
    else if (!histSheet) { Logger.log('❌ KPIHistory tab not found'); }
    else if (weekAlreadySaved(histSheet, monday)) {
      Logger.log('⏭ KPIHistory: this week already saved — skipped');
    } else {
      var kpiData = kpiSheet.getRange(2, 1, 11, 3).getValues();
      var rows    = kpiData
        .filter(function(r) { return r[0] !== ''; })
        .map(function(r)    { return [monday, r[0], r[1], r[2]]; });

      if (rows.length > 0) {
        histSheet
          .getRange(histSheet.getLastRow() + 1, 1, rows.length, 4)
          .setValues(rows);
        Logger.log('✅ KPIHistory: saved ' + rows.length + ' rows');
      }
    }
  } catch (e) {
    Logger.log('❌ KPIHistory error: ' + e.message);
  }

  // ── Save Freelancer History ──
  try {
    var flSheet     = ss.getSheetByName('Freelancers');
    var flHistSheet = ss.getSheetByName('FreelancerHistory');

    if (!flSheet)     { Logger.log('❌ Freelancers tab not found');       }
    else if (!flHistSheet) { Logger.log('❌ FreelancerHistory tab not found'); }
    else if (weekAlreadySaved(flHistSheet, monday)) {
      Logger.log('⏭ FreelancerHistory: this week already saved — skipped');
    } else {
      var lastRow = flSheet.getLastRow();
      if (lastRow < 2) {
        Logger.log('⚠ Freelancers tab has no data rows');
      } else {
        var flData = flSheet.getRange(2, 1, lastRow - 1, 11).getValues();
        var flRows = flData
          .filter(function(r) { return r[0] !== ''; })
          .map(function(r)    { return [monday].concat(r); });

        if (flRows.length > 0) {
          flHistSheet
            .getRange(flHistSheet.getLastRow() + 1, 1, flRows.length, 12)
            .setValues(flRows);
          Logger.log('✅ FreelancerHistory: saved ' + flRows.length + ' rows');
        }
      }
    }
  } catch (e) {
    Logger.log('❌ FreelancerHistory error: ' + e.message);
  }

  Logger.log('Done.');
}

function testScript() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log('Checking tabs...');
  var tabs = ['KPIs', 'Leads', 'Freelancers', 'ToolsROI', 'KPIHistory', 'FreelancerHistory'];
  tabs.forEach(function(name) {
    var sheet = ss.getSheetByName(name);
    Logger.log((sheet ? '✅' : '❌') + '  ' + name + (sheet ? '  (' + (sheet.getLastRow() - 1) + ' data rows)' : ' — NOT FOUND'));
  });
  Logger.log('Test complete.');
}

function createWeeklyTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) {
    if (t.getHandlerFunction() === 'autoSaveHistory') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('autoSaveHistory')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(9)
    .create();
  Logger.log('✅ Trigger set — autoSaveHistory runs every Monday at 9 AM');
}
