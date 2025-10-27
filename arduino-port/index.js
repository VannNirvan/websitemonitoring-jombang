const http = require('http');
const fs = require('fs');
const path = require('path');
const util = require('util');
const { Server } = require("socket.io");
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// --- Log to file ---
const log_file = fs.createWriteStream(path.join(__dirname, 'arduino-port.log'), {flags : 'w'});
const log_stdout = process.stdout;

console.log = function(d) {
  log_file.write(util.format(d) + '\n');
  log_stdout.write(util.format(d) + '\n');
};
console.error = console.log;

process.on('uncaughtException', function (err) {
  console.error('[arduino-port] FATAL UNCAUGHT EXCEPTION:', err.stack || err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[arduino-port] FATAL UNHANDLED REJECTION:', reason.stack || reason);
});

const server = http.createServer();
const io = new Server(server, {
    cors: { origin: "*" } // Allow all origins for simplicity
});

const PORT = 3001;

let serialPort = null;
let parser = null;

let isBuzzerActive = false;
let buzzerTimeoutId = null;
const CDS_DARK_THRESHOLD = 300; // This value might need adjustment based on actual sensor readings

// --- Main Socket Logic ---
io.on('connection', (socket) => {
    console.log(`[arduino-port] Web client connected: ${socket.id}`);

    // Send current status on connection
    socket.emit('status', { 
        isConnected: serialPort ? serialPort.isOpen : false,
        portName: serialPort ? serialPort.path : null
    });

    // --- Port Management ---
    socket.on('list-ports', async (callback) => {
        try {
            const ports = await SerialPort.list();
            callback(ports);
        } catch (err) {
            console.error("Error listing ports:", err);
            callback([]);
        }
    });

    socket.on('connect-port', (portName) => {
        if (serialPort && serialPort.isOpen) {
            if (serialPort.path === portName) {
                console.log(`Already connected to ${portName}.`);
                socket.emit('notification', { type: 'success', message: `Already connected to ${portName}` });
                return;
            }
            console.log(`Closing port ${serialPort.path} to connect to ${portName}`);
            serialPort.close();
        }

        console.log(`[arduino-port] Attempting to create SerialPort object for: ${portName}`);
        serialPort = new SerialPort({ path: portName, baudRate: 9600 });
        parser = serialPort.pipe(new ReadlineParser({ delimiter: '\r\n' }));

        serialPort.on('open', () => {
            console.log(`[arduino-port] SUCCESS: Serial port ${portName} opened.`);
            io.emit('status', { isConnected: true, portName: portName });
        });

        parser.on('data', (data) => {
            try {
                console.log(`[arduino-port] DATA: Received from Arduino: ${data}`); // Log received data
                io.emit('serialdata', data);

                const sensorData = (data || '').split(',').reduce((acc, part) => {
                    const [key, value] = part.split(':');
                    if (key && value) acc[key.trim()] = value.trim();
                    return acc;
                }, {});

                const cdsValue = parseInt(sensorData.A1);

                if (!isNaN(cdsValue)) {
                    if (cdsValue < CDS_DARK_THRESHOLD && !isBuzzerActive) {
                        console.log('[arduino-port] Darkness detected. Activating buzzer for 5 seconds.');
                        isBuzzerActive = true;
                        if (serialPort && serialPort.isOpen) {
                            serialPort.write('BUZZER_ON', (err) => {
                                if (err) console.error('Error writing BUZZER_ON to serial port:', err.message);
                            });
                        }
                        buzzerTimeoutId = setTimeout(() => {
                            console.log('[arduino-port] Buzzer 5-second duration ended. Deactivating buzzer.');
                            if (serialPort && serialPort.isOpen) {
                                serialPort.write('BUZZER_OFF', (err) => {
                                    if (err) console.error('Error writing BUZZER_OFF to serial port:', err.message);
                                });
                            }
                            isBuzzerActive = false;
                            buzzerTimeoutId = null;
                        }, 5000); // 5 seconds
                    } else if (cdsValue >= CDS_DARK_THRESHOLD && isBuzzerActive && buzzerTimeoutId) {
                        // If light returns before 5 seconds, stop buzzer immediately
                        console.log('[arduino-port] Light detected. Stopping buzzer early.');
                        clearTimeout(buzzerTimeoutId);
                        if (serialPort && serialPort.isOpen) {
                            serialPort.write('BUZZER_OFF', (err) => {
                                if (err) console.error('Error writing BUZZER_OFF to serial port:', err.message);
                            });
                        }
                        isBuzzerActive = false;
                        buzzerTimeoutId = null;
                    }
                }
            } catch (e) {
                console.error('[arduino-port] CRITICAL ERROR while processing data:', e);
            }
        });

        serialPort.on('error', (err) => {
            console.error(`[arduino-port] FATAL ERROR on ${portName}:`, err.message);
            io.emit('notification', { type: 'error', message: `Error: ${err.message}` });
            serialPort = null;
            io.emit('status', { isConnected: false, portName: null });
        });

        serialPort.on('close', () => {
            console.log(`Port ${portName} closed.`);
            serialPort = null;
            io.emit('status', { isConnected: false, portName: null });
        });
    });

    socket.on('disconnect-port', () => {
        if (serialPort && serialPort.isOpen) {
            serialPort.close();
        }
    });

    // --- Command Forwarding ---
    socket.on('command', (command) => {
        if (serialPort && serialPort.isOpen) {
            serialPort.write(command, (err) => {
                if (err) {
                    console.error('Error writing to serial port:', err.message);
                }
            });
        } else {
            socket.emit('notification', { type: 'error', message: 'Cannot send command: Arduino not connected.' });
        }
    });

    socket.on('disconnect', () => {
        console.log(`[arduino-port] Web client disconnected: ${socket.id}`);
    });
});

// --- Server Start ---
server.listen(PORT, () => {
    console.log(`[arduino-port] Server listening on port ${PORT}`);
});
