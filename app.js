import { mqttConfig } from "./config.js";

const dot = document.getElementById("dot");
const statusText = document.getElementById("statusText");
const btnConnect = document.getElementById("btnConnect");
const btnPush = document.getElementById("btnPush");
const msg = document.getElementById("msg");
const trackingId = document.getElementById("trackingId");
const userId = document.getElementById("userId");
const jwtToken = document.getElementById("jwtToken");
const lat = document.getElementById("lat");
const lng = document.getElementById("lng");
const logList = document.getElementById("logList");

let client = null;
let currentEtaTopic = null;

function subscribeEtaTopic() {
  if (!client?.isConnected()) return;
  const tid = trackingId.value.trim();
  const newTopic = tid ? `location/${tid}/eta` : null;
  if (currentEtaTopic && currentEtaTopic !== newTopic) {
    client.unsubscribe(currentEtaTopic);
    currentEtaTopic = null;
  }
  if (newTopic) {
    client.subscribe(newTopic, { qos: 0 });
    currentEtaTopic = newTopic;
    addLog(`[SUB] Đã subscribe: ${newTopic}`, "receive");
  }
}

function addLog(text, type = "push") {
  const time = new Date().toLocaleTimeString("vi-VN");
  const item = document.createElement("div");
  item.className = `log-item ${type}`;
  item.innerHTML = `<div class="time">${time}</div>${text}`;
  logList.insertBefore(item, logList.firstChild);
}

function showMsg(text, type = "") {
  msg.textContent = text;
  msg.className = "msg " + type;
}

function setConnected(connected) {
  dot.classList.toggle("connected", connected);
  statusText.textContent = connected ? "Đã kết nối" : "Chưa kết nối";
  btnPush.disabled = !connected;
}

function connect() {
  if (client?.isConnected()) {
    client.disconnect();
  }
  client = null;
  currentEtaTopic = null;

  const clientId = "push_" + Math.random().toString(16).slice(2, 10);
  client = new Paho.Client(
    mqttConfig.host,
    Number(mqttConfig.port),
    mqttConfig.path,
    clientId
  );

  client.onConnectionLost = () => {
    setConnected(false);
    currentEtaTopic = null;
    showMsg("Mất kết nối MQTT", "error");
  };

  const options = {
    onSuccess: () => {
      setConnected(true);
      showMsg("Kết nối MQTT thành công", "success");
      client.subscribe("location/#", { qos: 0 });
      subscribeEtaTopic();
      client.onMessageArrived = (msg) => {
        const topic = msg.destinationName;
        const payload = msg.payloadString;
        let display = `[RECEIVE] Topic: ${topic}\n${payload}`;
        try {
          const parsed = JSON.parse(payload);
          display = `[RECEIVE] Topic: ${topic}\n${JSON.stringify(parsed, null, 2)}`;
        } catch (_) {}
        addLog(display, "receive");
      };
    },
    onFailure: (err) => {
      setConnected(false);
      showMsg("Lỗi: " + (err.errorMessage || "Kết nối thất bại"), "error");
    },
    useSSL: true,
    userName: mqttConfig.userName,
    password: mqttConfig.password,
    reconnect: true,
    cleanSession: true,
    mqttVersion: 4,
  };

  client.connect(options);
}

function pushLocation() {
  if (!client?.isConnected()) {
    showMsg("Vui lòng kết nối MQTT trước!", "error");
    return;
  }
  const tid = trackingId.value.trim();
  if (!tid) {
    showMsg("Vui lòng nhập Tracking ID!", "error");
    return;
  }

  const payload = {
    trackingId: tid,
    deviceId: "web-simulator",
    userId: userId.value.trim() || "rsa_test1",
    timestamp: Date.now(),
    jwtToken: jwtToken.value.trim() || "",
    locations: [
      {
        lat: parseFloat(lat.value) || 21.0285,
        lon: parseFloat(lng.value) || 105.8542,
        timestamp: Date.now(),
      },
    ],
  };

  const topic = `location/${tid}/batch-update`;
  const message = new Paho.Message(JSON.stringify(payload));
  message.destinationName = topic;

  client.send(message);
  const loc = payload.locations[0];
  const logText = `[PUSH] Topic: ${topic}\n${JSON.stringify(payload, null, 2)}`;
  addLog(logText, "push");
  showMsg(`Đã push: ${loc.lat.toFixed(5)}, ${loc.lon.toFixed(5)}`, "success");
}

trackingId.addEventListener("input", subscribeEtaTopic);
trackingId.addEventListener("change", subscribeEtaTopic);
btnConnect.addEventListener("click", connect);
btnPush.addEventListener("click", pushLocation);
