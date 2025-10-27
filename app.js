const express = require('express');
const session = require('express-session');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require("socket.io");
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const logger = require('./logger');

// --- Global Error Handlers ---
process.on('uncaughtException', function (err) {
  logger.error('[FATAL UNCAUGHT EXCEPTION]:', err.stack || err);
});
process.on('unhandledRejection', (reason, promise) => {
  logger.error('[FATAL UNHANDLED REJECTION]:', reason.stack || reason);
});

// --- App and Server Setup ---
const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = 3000;

// --- User Authentication Setup ---
let users = [];
try {
    const usersPath = path.join(__dirname, 'users.json');
    users = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
    logger.info("Successfully loaded users.");
} catch (error) {
    logger.error("Could not load users.json:", error.message);
}

// --- App State ---
let feedCounts = { chicken: 0, cow: 0 };
const SERVO_LOG_PATH = path.join(__dirname, 'servo_log.json');

// --- App Configuration ---
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'smart-farmer-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }
}));

// --- Arduino & Serial Port State ---
let serialPort = null;
let parser = null;
let arduinoServerState = { isConnected: false, portName: null };
let lastSerialData = "Connecting to Arduino...";

// --- Middleware ---
function isAuthenticated(req, res, next) {
    if (req.session.loggedIn) next();
    else res.redirect('/login');
}

// --- Routes ---
app.get('/login', (req, res) => res.render('login', { error: null }));

app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = users.find(u => u.username === username && u.password === password);
    if (user) {
        req.session.loggedIn = true;
        req.session.username = user.username;
        req.session.role = user.role;
        if (user.role === 'owner') {
            res.redirect('/monitoring-owner');
        } else {
            res.redirect('/monitoring-worker');
        }
    } else {
        res.render('login', { error: 'Invalid username or password' });
    }
});

app.get('/', isAuthenticated, (req, res) => {
    if (req.session.role === 'owner' || req.session.role === 'developer') {
        return res.redirect('/monitoring-owner');
    }
    if (req.session.role === 'worker') {
        if (req.session.portIsSelected && arduinoServerState.isConnected) {
            res.render('monitoring-worker', { username: req.session.username || 'User' });
        } else {
            if (!arduinoServerState.isConnected) {
                req.session.portIsSelected = false;
            }
            SerialPort.list().then(ports => {
                res.render('select_port', { ports: ports || [] });
            }).catch(err => {
                logger.error("Error listing ports:", err);
                res.render('select_port', { ports: [] });
            });
        }
    } else {
        // Fallback or error for unknown roles
        res.redirect('/login');
    }
});

app.get('/monitoring-owner', isAuthenticated, (req, res) => {
    if (req.session.role !== 'owner' && req.session.role !== 'developer') {
        return res.redirect('/');
    }
    fs.readFile(SERVO_LOG_PATH, 'utf8', (err, data) => {
        let irLogs = [];
        if (!err && data) {
            try {
                irLogs = JSON.parse(data);
            } catch (e) {
                logger.error('Error parsing servo_log.json:', e);
            }
        }
        res.render('monitoring-owner', {
            username: req.session.username || 'Owner',
            chickenFeedCount: feedCounts.chicken,
            cowWaterCount: feedCounts.cow,
            irLogs: irLogs
        });
    });
});

app.post('/select-port', isAuthenticated, (req, res) => {
    const { port } = req.body;
    if (port) {
        connectToArduino(port);
        req.session.portIsSelected = true;
        res.render('connecting', { portName: port });
    } else {
        res.redirect('/');
    }
});

app.get('/monitoring-worker', isAuthenticated, (req, res) => {
    if (req.session.role !== 'worker' && req.session.role !== 'developer') {
        return res.redirect('/');
    }
    if (req.session.portIsSelected && arduinoServerState.isConnected) {
        res.render('monitoring-worker', { username: req.session.username || 'User' });
    } else {
        if (!arduinoServerState.isConnected) {
            req.session.portIsSelected = false;
        }
        SerialPort.list().then(ports => {
            res.render('select_port', { ports: ports || [] });
        }).catch(err => {
            logger.error("Error listing ports:", err);
            res.render('select_port', { ports: [] });
        });
    }
});

app.post('/feed/:animal', isAuthenticated, (req, res) => {
    const { animal } = req.params;

    if (animal === 'chicken') {
        // Simulate success for chicken feeding, as Arduino no longer handles it
        if (feedCounts.hasOwnProperty(animal)) {
            feedCounts[animal]++;
            io.emit('feedCountUpdate', feedCounts);
        }
        logger.info(`Simulated command for "feed_chicken" processed.`);
        return res.status(200).send({ success: true, message: `Simulated command "feed_chicken" sent.` });
    } else if (animal === 'cow') {
        // Simulate success for cow watering, as Arduino no longer handles it
        if (feedCounts.hasOwnProperty(animal)) {
            feedCounts[animal]++;
            io.emit('feedCountUpdate', feedCounts);
        }
        logger.info(`Simulated command for "water_cow_on" processed.`);
        return res.status(200).send({ success: true, message: `Simulated command "water_cow_on" sent.` });
    } else {
        return res.status(400).send({ success: false, message: 'Invalid animal' });
    }
});

app.get('/servo-log', isAuthenticated, (req, res) => {
    if (req.session.role !== 'owner') {
        return res.status(403).send({ error: 'Unauthorized' });
    }
    fs.readFile(SERVO_LOG_PATH, 'utf8', (err, data) => {
        if (err) {
            if (err.code === 'ENOENT') {
                return res.json([]); // Return empty array if file doesn't exist
            }
            logger.error('Error reading servo log:', err);
            return res.status(500).send({ error: 'Failed to read servo log' });
        }
        res.json(JSON.parse(data));
    });
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
});

// --- Socket.IO to Browser Clients ---
io.on('connection', (socket) => {
    logger.info('Browser client connected:', socket.id);
    socket.emit('status', arduinoServerState);
    socket.emit('feedCountUpdate', feedCounts);

    if (lastSerialData !== "") {
        try {
            const sensorData = (lastSerialData || '').split(',').reduce((acc, part) => {
                const [key, value] = part.split(':');
                if (key && value) acc[key.trim()] = value.trim();
                return acc;
            }, {});
            if (Object.keys(sensorData).length > 0) {
                socket.emit('sensorData', sensorData);
            }
        } catch (e) {
            logger.error('[SOCKET.IO] Error parsing lastSerialData on new connection:', e);
        }
    }

    socket.on('command', (command) => {
        logger.info(`Relaying command to Arduino: ${command}`);
        if (serialPort && serialPort.isOpen) {
            serialPort.write(command, (err) => {
                if (err) logger.error('Error writing to serial port:', err.message);
            });
        }
    });
});

// --- Serial Port Connection Logic ---
function connectToArduino(portName) {
    if (serialPort && serialPort.isOpen) {
        if (serialPort.path === portName) {
            logger.info(`Already connected to ${portName}.`);
            return;
        }
        serialPort.close();
    }

    serialPort = new SerialPort({ path: portName, baudRate: 9600 });
    parser = serialPort.pipe(new ReadlineParser({ delimiter: '\r\n' }));

    serialPort.on('open', () => {
        logger.info(`[SERIAL] SUCCESS: Serial port ${portName} opened.`);
        arduinoServerState = { isConnected: true, portName: portName };
        io.emit('status', arduinoServerState);
    });

    parser.on('data', (data) => {
        lastSerialData = data;
        try {
            const sensorData = (data || '').split(',').reduce((acc, part) => {
                const [key, value] = part.split(':');
                if (key && value) acc[key.trim()] = value.trim();
                return acc;
            }, {});

            // Map mq2 to gas for frontend compatibility
            if (sensorData.mq2) {
                sensorData.gas = sensorData.mq2;
                logger.info({ mq2_value: sensorData.mq2 }, "MQ2 sensor value received and mapped to gas.");
            }

            if (data.includes('IR Detected')) {
                logServoActivity(sensorData.servoPos);
            }

            logger.info({ sensorData }, "Emitting sensorData:");
            io.emit('sensorData', sensorData);

        } catch (e) {
            logger.error('[SERIAL] CRITICAL ERROR while processing data:', e);
        }
    });

    serialPort.on('error', (err) => {
        logger.error(`[SERIAL] FATAL ERROR on ${portName}:`, err.message);
        arduinoServerState = { isConnected: false, portName: null };
        io.emit('status', arduinoServerState);
    });

    serialPort.on('close', () => {
        logger.info(`[SERIAL] Port ${portName} closed.`);
        arduinoServerState = { isConnected: false, portName: null };
        io.emit('status', arduinoServerState);
    });
}

function logServoActivity(servoPosition) {
    const logEntry = {
        time: new Date().toLocaleString(),
        activity: 'Servo Opened',
        servoPos: servoPosition
    };

    fs.readFile(SERVO_LOG_PATH, 'utf8', (err, data) => {
        let logs = [];
        if (!err && data) {
            try {
                logs = JSON.parse(data);
            } catch (e) {
                logger.error('Error parsing servo_log.json:', e);
            }
        }
        logs.unshift(logEntry); // Add new entry to the beginning
        if (logs.length > 50) {
            logs.pop(); // Keep the log size manageable
        }

        fs.writeFile(SERVO_LOG_PATH, JSON.stringify(logs, null, 2), (err) => {
            if (err) {
                logger.error('Error writing to servo log:', err);
            } else {
                io.emit('servoLogUpdate', logs); // Notify clients of the update
            }
        });
    });
}

// --- Server Start ---
server.listen(PORT, () => {
    logger.info(`[HTTP] Web server running on http://localhost:${PORT}`);
});