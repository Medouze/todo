// Configuration IndexedDB
const DB_NAME = 'TodoListDB';
const DB_VERSION = 1;
const STORE_NAME = 'tasks';
let db = null;
let currentTab = 'active';

// ========== FONCTIONS BASE DE DONNÉES ==========

// Initialisation de la base de données
function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            db = request.result;
            resolve(db);
        };
        
        request.onupgradeneeded = (event) => {
            db = event.target.result;
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            store.createIndex('completed', 'completed', { unique: false });
            store.createIndex('createdAt', 'createdAt', { unique: false });
        };
    });
}

// Ajouter une tâche à la base de données
function addTaskToDB(task) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.add(task);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Mettre à jour une tâche dans la base de données
function updateTaskInDB(task) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.put(task);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Supprimer une tâche de la base de données
function deleteTaskFromDB(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(id);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Récupérer toutes les tâches de la base de données
function getAllTasksFromDB() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Vider toutes les tâches terminées de la base de données
function clearCompletedTasksFromDB() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = (event) => {
            const tasks = event.target.result;
            const completedTasks = tasks.filter(task => task.completed === true);
            const deleteTransaction = db.transaction([STORE_NAME], 'readwrite');
            const deleteStore = deleteTransaction.objectStore(STORE_NAME);

            completedTasks.forEach(task => {
                deleteStore.delete(task.id);
            });

            deleteTransaction.oncomplete = () => resolve();
            deleteTransaction.onerror = () => reject(deleteTransaction.error);
        };

        request.onerror = () => reject(request.error);
    });
}

// ========== FONCTIONS UTILITAIRES ==========

// Formater une date
function formatDate(date) {
    return new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

// ========== FONCTIONS DE L'APPLICATION ==========

// Ajouter une nouvelle tâche
async function addTask() {
    const taskInput = document.getElementById('taskInput');
    const text = taskInput.value.trim();
    if (text === '') return;

    const newTask = {
        id: Date.now(),
        text: text,
        completed: false,
        pendingCompletion: false,
        createdAt: new Date().toISOString(),
        completedAt: null
    };

    try {
        await addTaskToDB(newTask);
        taskInput.value = '';
        await renderTasks();
    } catch (error) {
        console.error('Erreur lors de l\'ajout de la tâche:', error);
    }
}

// Basculer l'état d'une tâche (actif → en validation → terminé)
async function toggleTask(id) {
    try {
        const tasks = await getAllTasksFromDB();
        const task = tasks.find(t => t.id === id);
        if (task) {
            if (!task.pendingCompletion && !task.completed) {
                // Première étape : marquer en attente de validation
                task.pendingCompletion = true;
            } else if (task.pendingCompletion) {
                // Annuler la validation en attente
                task.pendingCompletion = false;
            } else if (task.completed) {
                // Décocher une tâche terminée (la remettre active)
                task.completed = false;
                task.completedAt = null;
                task.pendingCompletion = false;
            }
            await updateTaskInDB(task);
            await renderTasks();
        }
    } catch (error) {
        console.error('Erreur lors de la mise à jour de la tâche:', error);
    }
}

// Valider définitivement une tâche
async function validateTask(id) {
    try {
        const tasks = await getAllTasksFromDB();
        const task = tasks.find(t => t.id === id);
        if (task && task.pendingCompletion) {
            task.completed = true;
            task.pendingCompletion = false;
            task.completedAt = new Date().toISOString();
            await updateTaskInDB(task);
            await renderTasks();
        }
    } catch (error) {
        console.error('Erreur lors de la validation de la tâche:', error);
    }
}

// Annuler la validation d'une tâche
async function cancelValidation(id) {
    try {
        const tasks = await getAllTasksFromDB();
        const task = tasks.find(t => t.id === id);
        if (task && task.pendingCompletion) {
            task.pendingCompletion = false;
            await updateTaskInDB(task);
            await renderTasks();
        }
    } catch (error) {
        console.error('Erreur lors de l\'annulation:', error);
    }
}

// Supprimer une tâche
async function deleteTask(id) {
    if (confirm('Êtes-vous sûr de vouloir supprimer cette tâche ?')) {
        try {
            await deleteTaskFromDB(id);
            await renderTasks();
        } catch (error) {
            console.error('Erreur lors de la suppression de la tâche:', error);
        }
    }
}

// Restaurer une tâche terminée (la remettre active)
async function restoreTask(id) {
    try {
        const tasks = await getAllTasksFromDB();
        const task = tasks.find(t => t.id === id);
        if (task) {
            task.completed = false;
            task.pendingCompletion = false;
            task.completedAt = null;
            await updateTaskInDB(task);
            await renderTasks();
        }
    } catch (error) {
        console.error('Erreur lors de la restauration de la tâche:', error);
    }
}

// Vider toutes les tâches terminées
async function clearCompletedTasks() {
    if (confirm('Êtes-vous sûr de vouloir supprimer toutes les tâches terminées ?')) {
        try {
            await clearCompletedTasksFromDB();
            await renderTasks();
        } catch (error) {
            console.error('Erreur lors de la suppression des tâches terminées:', error);
        }
    }
}

// ========== FONCTIONS DE RENDU ==========

// Créer l'élément HTML d'une tâche
function renderTaskItem(task, showBadge = false) {
    const taskElement = document.createElement('div');
    let className = 'task-item';
    if (task.completed) className += ' completed';
    else if (task.pendingCompletion) className += ' pending-completion';
    
    taskElement.className = className;
    
    const dateText = task.completed && task.completedAt 
        ? `Terminée le ${formatDate(new Date(task.completedAt))}`
        : `Créée le ${formatDate(new Date(task.createdAt))}`;
    
    let badge = '';
    if (showBadge) {
        if (task.completed) {
            badge = `<span class="task-badge badge-completed">Terminée</span>`;
        } else if (task.pendingCompletion) {
            badge = `<span class="task-badge badge-validation">En validation</span>`;
        } else {
            badge = `<span class="task-badge badge-pending">En attente</span>`;
        }
    }

    let checkboxClass = 'task-checkbox';
    if (task.completed) checkboxClass += ' checked';
    else if (task.pendingCompletion) checkboxClass += ' pending';

    let actions = '';
    if (task.pendingCompletion) {
        actions = `
            <button class="action-btn validate-btn" onclick="validateTask(${task.id})" title="Valider la tâche">✓</button>
            <button class="action-btn cancel-btn" onclick="cancelValidation(${task.id})" title="Annuler">✕</button>
        `;
    } else {
        actions = `
            ${task.completed && currentTab === 'all' 
                ? `<button class="action-btn restore-btn" onclick="restoreTask(${task.id})" title="Remettre en actif">↩</button>`
                : ''
            }
            <button class="action-btn delete-btn" onclick="deleteTask(${task.id})" title="Supprimer">🗑</button>
        `;
    }

    taskElement.innerHTML = `
        <div class="${checkboxClass}" onclick="toggleTask(${task.id})"></div>
        <div class="task-content">
            <span class="task-text">${task.text}${badge}</span>
            <span class="task-date">${dateText}</span>
        </div>
        <div class="task-actions">
            ${actions}
        </div>
    `;
    return taskElement;
}

// Afficher toutes les tâches
async function renderTasks() {
    try {
        const tasks = await getAllTasksFromDB();
        const activeTasks = tasks.filter(t => !t.completed).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        const completedTasks = tasks.filter(t => t.completed).sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
        // Modification : seules les tâches complètement terminées apparaissent dans l'historique
        const allTasks = completedTasks.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));

        // Section tâches actives
        const activeList = document.getElementById('activeTaskList');
        if (activeTasks.length === 0) {
            activeList.innerHTML = '<div class="empty-state">Aucune tâche active.<br>Toutes vos tâches sont terminées ! 🎉</div>';
        } else {
            activeList.innerHTML = '';
            activeTasks.forEach(task => {
                activeList.appendChild(renderTaskItem(task));
            });
        }

        // Section historique complet (seulement les tâches terminées)
        const allList = document.getElementById('allTaskList');
        if (allTasks.length === 0) {
            allList.innerHTML = '<div class="empty-state">Aucune tâche terminée.<br>L\'historique apparaîtra ici une fois vos tâches validées !</div>';
        } else {
            allList.innerHTML = '';
            allTasks.forEach(task => {
                allList.appendChild(renderTaskItem(task, true));
            });
        }

        // Mise à jour des statistiques
        document.getElementById('totalActiveTasks').textContent = activeTasks.length;
        document.getElementById('pendingTasks').textContent = completedTasks.length;
        document.getElementById('totalAllTasks').textContent = completedTasks.length;

    } catch (error) {
        console.error('Erreur lors du rendu des tâches:', error);
    }
}

// Changer d'onglet
function switchTab(tab) {
    currentTab = tab;
    
    // Mise à jour des onglets
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));
    
    document.querySelector(`.tab:nth-child(${tab === 'active' ? 1 : 2})`).classList.add('active');
    document.getElementById(tab === 'active' ? 'activeSection' : 'allSection').classList.add('active');
    
    // Masquer/afficher la section d'ajout de tâche selon l'onglet
    const taskInput = document.getElementById('taskInput');
    const addBtn = document.getElementById('addBtn');
    
    if (tab === 'active') {
        if (taskInput) taskInput.style.display = 'block';
        if (addBtn) addBtn.style.display = 'block';
    } else {
        if (taskInput) taskInput.style.display = 'none';
        if (addBtn) addBtn.style.display = 'none';
    }
}

// ========== INITIALISATION ==========

// Event listeners
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('addBtn').addEventListener('click', addTask);
    document.getElementById('taskInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            addTask();
        }
    });

    // ✅ Écouteur pour le bouton "Vider l'historique"
    const clearBtn = document.getElementById('clearCompletedBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
            e.preventDefault(); // Évite tout rechargement ou effet secondaire
            clearCompletedTasks(); // Appelle ta fonction normalement
        });
    }

    // Initialisation DB + affichage
    initDB().then(() => {
        renderTasks();
        document.getElementById('taskInput').focus();
    }).catch(error => {
        console.error('Erreur lors de l\'initialisation de la base de données:', error);
    });
});