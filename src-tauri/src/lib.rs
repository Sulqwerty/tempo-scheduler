use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};

const TASK_PREFIX: &str = "SchedulerApp_";
const BACKUP_FORMAT: &str = "tempo-task-scheduler";
const BACKUP_VERSION: u8 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TaskRecord {
    id: String,
    name: String,
    program: String,
    entry_point: String,
    arguments: String,
    working_directory: String,
    schedule_type: String,
    schedule_date: String,
    schedule_time: String,
    days: Vec<String>,
    month_day: u8,
    enabled: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TaskInput {
    name: String,
    program: String,
    entry_point: String,
    arguments: String,
    working_directory: String,
    schedule_type: String,
    schedule_date: String,
    schedule_time: String,
    days: Vec<String>,
    month_day: u8,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TaskBackup {
    format: String,
    version: u8,
    exported_at: u64,
    tasks: Vec<TaskRecord>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ImportResult {
    imported: usize,
    skipped: usize,
    errors: Vec<String>,
}

fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| format!("Tidak dapat membuat folder data: {e}"))?;
    Ok(dir.join("tasks.json"))
}

fn read_records(app: &AppHandle) -> Result<Vec<TaskRecord>, String> {
    let file = data_file(app)?;
    if !file.exists() {
        return Ok(Vec::new());
    }
    let raw =
        fs::read_to_string(file).map_err(|e| format!("Tidak dapat membaca daftar task: {e}"))?;
    serde_json::from_str(&raw).map_err(|e| format!("Data task tidak valid: {e}"))
}

fn write_records(app: &AppHandle, records: &[TaskRecord]) -> Result<(), String> {
    let file = data_file(app)?;
    let raw = serde_json::to_string_pretty(records).map_err(|e| e.to_string())?;
    fs::write(file, raw).map_err(|e| format!("Tidak dapat menyimpan daftar task: {e}"))
}

fn run_schtasks(args: &[String]) -> Result<String, String> {
    let output = Command::new("schtasks.exe")
        .args(args)
        .output()
        .map_err(|e| format!("Windows Task Scheduler tidak dapat dijalankan: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if output.status.success() {
        Ok(stdout)
    } else {
        Err(if !stderr.is_empty() {
            stderr
        } else if !stdout.is_empty() {
            stdout
        } else {
            "Windows menolak operasi task.".into()
        })
    }
}

fn xml_escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn trigger_xml(record: &TaskRecord) -> Result<String, String> {
    if record.schedule_time.len() != 5 || !record.schedule_time.contains(':') {
        return Err("Format waktu harus HH:MM.".into());
    }
    let boundary = format!("{}T{}:00", record.schedule_date, record.schedule_time);
    let base = format!("<StartBoundary>{boundary}</StartBoundary><Enabled>true</Enabled>");
    let trigger = match record.schedule_type.as_str() {
        "once" => format!("<TimeTrigger>{base}</TimeTrigger>"),
        "daily" => format!(
            "<CalendarTrigger>{base}<ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger>"
        ),
        "weekly" => {
            if record.days.is_empty() {
                return Err("Pilih setidaknya satu hari untuk jadwal mingguan.".into());
            }
            let valid = [
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
                "Sunday",
            ];
            let days = record
                .days
                .iter()
                .filter(|day| valid.contains(&day.as_str()))
                .map(|day| format!("<{day}/>"))
                .collect::<String>();
            if days.is_empty() {
                return Err("Pilihan hari tidak valid.".into());
            }
            format!(
                "<CalendarTrigger>{base}<ScheduleByWeek><WeeksInterval>1</WeeksInterval><DaysOfWeek>{days}</DaysOfWeek></ScheduleByWeek></CalendarTrigger>"
            )
        }
        "monthly" => {
            if !(1..=31).contains(&record.month_day) {
                return Err("Tanggal bulanan harus antara 1 dan 31.".into());
            }
            let months = [
                "January",
                "February",
                "March",
                "April",
                "May",
                "June",
                "July",
                "August",
                "September",
                "October",
                "November",
                "December",
            ]
            .iter()
            .map(|month| format!("<{month}/>"))
            .collect::<String>();
            format!(
                "<CalendarTrigger>{base}<ScheduleByMonth><DaysOfMonth><Day>{}</Day></DaysOfMonth><Months>{months}</Months></ScheduleByMonth></CalendarTrigger>",
                record.month_day
            )
        }
        _ => return Err("Jenis jadwal tidak dikenal.".into()),
    };
    Ok(trigger)
}

fn task_xml(record: &TaskRecord) -> Result<String, String> {
    let trigger = trigger_xml(record)?;
    let program = xml_escape(&record.program);
    let working = xml_escape(&record.working_directory);
    let extension = Path::new(&record.program)
        .extension()
        .and_then(|x| x.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let (command, arguments) = if extension == "bat" {
        let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        let command = xml_escape(&format!("{windir}\\System32\\cmd.exe"));
        let batch_args = if record.arguments.trim().is_empty() {
            String::new()
        } else {
            format!(" {}", record.arguments)
        };
        let arguments = xml_escape(&format!(
            "/d /s /c \"\"{}\"{}\"",
            record.program, batch_args
        ));
        (command, arguments)
    } else if extension == "dll" {
        let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        let command = xml_escape(&format!("{windir}\\System32\\rundll32.exe"));
        let forwarded_args = if record.arguments.trim().is_empty() {
            String::new()
        } else {
            format!(" {}", record.arguments)
        };
        let arguments = xml_escape(&format!(
            "\"{}\",{}{}",
            record.program, record.entry_point, forwarded_args
        ));
        (command, arguments)
    } else {
        (program, xml_escape(&record.arguments))
    };
    Ok(format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Scheduler App: {}</Description></RegistrationInfo>
  <Triggers>{trigger}</Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><Enabled>{}</Enabled><Hidden>false</Hidden><RunOnlyIfIdle>false</RunOnlyIfIdle><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT72H</ExecutionTimeLimit><Priority>7</Priority></Settings>
  <Actions Context="Author"><Exec><Command>{command}</Command><Arguments>{arguments}</Arguments><WorkingDirectory>{working}</WorkingDirectory></Exec></Actions>
</Task>"#,
        xml_escape(&record.name),
        record.enabled
    ))
}

fn register_task(record: &TaskRecord, app: &AppHandle) -> Result<(), String> {
    let xml = task_xml(record)?;
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let xml_path = dir.join(format!("{}.xml", record.id));
    // schtasks expects UTF-16 when the XML declaration specifies UTF-16.
    let mut utf16 = vec![0xFF, 0xFE];
    for unit in xml.encode_utf16() {
        utf16.extend_from_slice(&unit.to_le_bytes());
    }
    fs::write(&xml_path, utf16)
        .map_err(|e| format!("Tidak dapat menyiapkan definisi task: {e}"))?;
    let result = run_schtasks(&[
        "/Create".into(),
        "/TN".into(),
        record.id.clone(),
        "/XML".into(),
        xml_path.to_string_lossy().into_owned(),
        "/F".into(),
    ]);
    let _ = fs::remove_file(xml_path);
    result.map(|_| ())
}

fn validate_input(input: &TaskInput) -> Result<(), String> {
    validate_input_inner(input, true)
}

fn validate_import_input(input: &TaskInput) -> Result<(), String> {
    validate_input_inner(input, false)
}

fn validate_input_inner(input: &TaskInput, require_program_file: bool) -> Result<(), String> {
    if input.name.trim().is_empty() {
        return Err("Nama task harus diisi.".into());
    }
    if input.name.chars().count() > 80 {
        return Err("Nama task maksimal 80 karakter.".into());
    }
    let program = Path::new(&input.program);
    if require_program_file && !program.is_file() {
        return Err("File program tidak ditemukan.".into());
    }
    let extension = program
        .extension()
        .and_then(|x| x.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if extension != "exe" && extension != "bat" && extension != "dll" {
        return Err("Pilih file .exe, .bat, atau .dll.".into());
    }
    if extension == "dll"
        && (input.entry_point.trim().is_empty()
            || input.entry_point.contains([',', '"', '\n', '\r']))
    {
        return Err("DLL memerlukan nama entry point. Hindari koma dan tanda kutip.".into());
    }
    if input.schedule_date.len() != 10 {
        return Err("Pilih tanggal jadwal yang valid.".into());
    }
    if input.schedule_time.len() != 5 {
        return Err("Pilih waktu jadwal yang valid.".into());
    }
    Ok(())
}

fn make_record(id: String, input: TaskInput, enabled: bool) -> TaskRecord {
    let inferred_working_dir = Path::new(&input.program)
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .to_string_lossy()
        .to_string();
    TaskRecord {
        id,
        name: input.name.trim().to_string(),
        program: input.program,
        entry_point: input.entry_point,
        arguments: input.arguments,
        working_directory: if input.working_directory.trim().is_empty() {
            inferred_working_dir
        } else {
            input.working_directory
        },
        schedule_type: input.schedule_type,
        schedule_date: input.schedule_date,
        schedule_time: input.schedule_time,
        days: input.days,
        month_day: input.month_day,
        enabled,
    }
}

#[tauri::command]
fn list_tasks(app: AppHandle) -> Result<Vec<TaskRecord>, String> {
    let mut records = read_records(&app)?;
    records.retain(|record| record.id.starts_with(TASK_PREFIX));
    Ok(records)
}

#[tauri::command]
fn create_task(app: AppHandle, input: TaskInput) -> Result<TaskRecord, String> {
    validate_input(&input)?;
    let mut records = read_records(&app)?;
    if records
        .iter()
        .any(|record| record.name.eq_ignore_ascii_case(input.name.trim()))
    {
        return Err("Nama task tersebut sudah digunakan.".into());
    }
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis();
    let record = make_record(format!("{TASK_PREFIX}{stamp}"), input, true);
    register_task(&record, &app)?;
    records.push(record.clone());
    write_records(&app, &records)?;
    Ok(record)
}

#[tauri::command]
fn update_task(app: AppHandle, id: String, input: TaskInput) -> Result<TaskRecord, String> {
    validate_input(&input)?;
    if !id.starts_with(TASK_PREFIX) {
        return Err("Task ini bukan milik aplikasi.".into());
    }
    let mut records = read_records(&app)?;
    if records
        .iter()
        .any(|record| record.id != id && record.name.eq_ignore_ascii_case(input.name.trim()))
    {
        return Err("Nama task tersebut sudah digunakan.".into());
    }
    let index = records
        .iter()
        .position(|record| record.id == id)
        .ok_or("Task tidak ditemukan.")?;
    let record = make_record(id, input, records[index].enabled);
    register_task(&record, &app)?;
    records[index] = record.clone();
    write_records(&app, &records)?;
    Ok(record)
}

#[tauri::command]
fn duplicate_task(app: AppHandle, id: String) -> Result<TaskRecord, String> {
    if !id.starts_with(TASK_PREFIX) {
        return Err("Task ini bukan milik aplikasi.".into());
    }
    let mut records = read_records(&app)?;
    let source = records
        .iter()
        .find(|record| record.id == id)
        .cloned()
        .ok_or("Task tidak ditemukan.")?;

    let base_name = format!("{} (salinan)", source.name);
    let mut name = base_name.chars().take(80).collect::<String>();
    let mut suffix = 2;
    while records
        .iter()
        .any(|record| record.name.eq_ignore_ascii_case(&name))
    {
        let ending = format!(" (salinan {suffix})");
        let prefix_len = 80usize.saturating_sub(ending.chars().count());
        name = format!(
            "{}{ending}",
            source.name.chars().take(prefix_len).collect::<String>()
        );
        suffix += 1;
    }

    let mut stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_millis();
    let new_id = loop {
        let candidate = format!("{TASK_PREFIX}{stamp}");
        if !records.iter().any(|record| record.id == candidate) {
            break candidate;
        }
        stamp += 1;
    };

    let mut duplicate = source;
    duplicate.id = new_id;
    duplicate.name = name;
    register_task(&duplicate, &app)?;
    records.push(duplicate.clone());
    write_records(&app, &records)?;
    Ok(duplicate)
}

#[tauri::command]
fn set_task_enabled(app: AppHandle, id: String, enabled: bool) -> Result<(), String> {
    if !id.starts_with(TASK_PREFIX) {
        return Err("Task ini bukan milik aplikasi.".into());
    }
    let mut records = read_records(&app)?;
    let record = records
        .iter_mut()
        .find(|record| record.id == id)
        .ok_or("Task tidak ditemukan.")?;
    let action = if enabled { "/Enable" } else { "/Disable" };
    run_schtasks(&["/Change".into(), "/TN".into(), id, action.into()])?;
    record.enabled = enabled;
    write_records(&app, &records)
}

#[tauri::command]
fn run_task(id: String) -> Result<(), String> {
    if !id.starts_with(TASK_PREFIX) {
        return Err("Task ini bukan milik aplikasi.".into());
    }
    run_schtasks(&["/Run".into(), "/TN".into(), id])?;
    Ok(())
}

#[tauri::command]
fn delete_task(app: AppHandle, id: String) -> Result<(), String> {
    if !id.starts_with(TASK_PREFIX) {
        return Err("Task ini bukan milik aplikasi.".into());
    }
    run_schtasks(&["/Delete".into(), "/TN".into(), id.clone(), "/F".into()])?;
    let mut records = read_records(&app)?;
    records.retain(|record| record.id != id);
    write_records(&app, &records)
}

#[tauri::command]
fn export_tasks(app: AppHandle, path: String) -> Result<usize, String> {
    let records = read_records(&app)?
        .into_iter()
        .filter(|record| record.id.starts_with(TASK_PREFIX))
        .collect::<Vec<_>>();
    let count = records.len();
    let exported_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs();
    let backup = TaskBackup {
        format: BACKUP_FORMAT.into(),
        version: BACKUP_VERSION,
        exported_at,
        tasks: records,
    };
    let raw = serde_json::to_string_pretty(&backup).map_err(|e| e.to_string())?;
    fs::write(&path, raw).map_err(|e| format!("Tidak dapat menyimpan file ekspor: {e}"))?;
    Ok(count)
}

#[tauri::command]
fn import_tasks(app: AppHandle, path: String) -> Result<ImportResult, String> {
    let raw =
        fs::read_to_string(&path).map_err(|e| format!("Tidak dapat membaca file impor: {e}"))?;
    let backup: TaskBackup =
        serde_json::from_str(&raw).map_err(|e| format!("Format file task tidak valid: {e}"))?;
    if backup.format != BACKUP_FORMAT || backup.version != BACKUP_VERSION {
        return Err("Format atau versi file ekspor tidak didukung.".into());
    }

    let mut records = read_records(&app)?;
    let mut result = ImportResult {
        imported: 0,
        skipped: 0,
        errors: Vec::new(),
    };
    for mut imported in backup.tasks {
        let input = TaskInput {
            name: imported.name.clone(),
            program: imported.program.clone(),
            entry_point: imported.entry_point.clone(),
            arguments: imported.arguments.clone(),
            working_directory: imported.working_directory.clone(),
            schedule_type: imported.schedule_type.clone(),
            schedule_date: imported.schedule_date.clone(),
            schedule_time: imported.schedule_time.clone(),
            days: imported.days.clone(),
            month_day: imported.month_day,
        };
        let validation =
            validate_import_input(&input).and_then(|_| trigger_xml(&imported).map(|_| ()));
        if let Err(error) = validation {
            result.skipped += 1;
            result.errors.push(format!("{}: {error}", imported.name));
            continue;
        }

        if records
            .iter()
            .any(|record| record.name.eq_ignore_ascii_case(&imported.name))
        {
            imported.name = unique_import_name(&imported.name, &records);
        }
        let mut stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| e.to_string())?
            .as_millis();
        imported.id = loop {
            let candidate = format!("{TASK_PREFIX}{stamp}");
            if !records.iter().any(|record| record.id == candidate) {
                break candidate;
            }
            stamp += 1;
        };

        if let Err(error) = register_task(&imported, &app) {
            result.skipped += 1;
            result.errors.push(format!("{}: {error}", imported.name));
            continue;
        }
        records.push(imported);
        result.imported += 1;
    }
    write_records(&app, &records)?;
    Ok(result)
}

fn unique_import_name(original: &str, records: &[TaskRecord]) -> String {
    let mut suffix = 1;
    loop {
        let ending = if suffix == 1 {
            " (impor)".to_string()
        } else {
            format!(" (impor {suffix})")
        };
        let prefix_len = 80usize.saturating_sub(ending.chars().count());
        let candidate = format!(
            "{}{ending}",
            original.chars().take(prefix_len).collect::<String>()
        );
        if !records
            .iter()
            .any(|record| record.name.eq_ignore_ascii_case(&candidate))
        {
            return candidate;
        }
        suffix += 1;
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            list_tasks,
            create_task,
            update_task,
            duplicate_task,
            set_task_enabled,
            run_task,
            delete_task,
            export_tasks,
            import_tasks
        ])
        .run(tauri::generate_context!())
        .expect("error while running Scheduler App");
}
