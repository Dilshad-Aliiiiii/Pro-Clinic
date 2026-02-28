// --- Supabase Setup ---
const supabaseUrl = 'https://utaiptvgkmwzaolufajc.supabase.co';
const supabaseKey = 'sb_publishable_XhlQDqSvmVZzulsZhTIMSw_jYGSqd3i';
const supabase = window.supabase.createClient(supabaseUrl, supabaseKey);

// --- State ---
let tasks = [];
let currentFilter = 'all';

// --- DOM Elements ---
const taskForm = document.getElementById('task-form');
const taskListEl = document.getElementById('task-list');
const tasksCountEl = document.getElementById('total-tasks-count');
const loadingSpinner = document.getElementById('loading-spinner');
const filterBtns = document.querySelectorAll('.filter-btn');

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    fetchTasks();

    // Setup Form Listener
    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const titleInput = document.getElementById('task-title');
        const priorityInput = document.getElementById('task-priority');
        const btn = document.getElementById('submit-btn');

        const title = titleInput.value.trim();
        if (!title) return;

        // UI Loading state
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Adding...';
        btn.disabled = true;

        const newTask = {
            title: title,
            priority: priorityInput.value,
            is_completed: false
        };

        const { data, error } = await supabase
            .from('tasks')
            .insert([newTask])
            .select();

        // Revert UI Loading state
        btn.innerHTML = '<i class="fa-solid fa-plus"></i> Add Task';
        btn.disabled = false;

        if (error) {
            console.error("Error inserting task:", error);
            alert("Failed to add task. Did you create the Supabase table?");
            return;
        }

        taskForm.reset();

        // Add to local state and re-render
        if (data && data.length > 0) {
            tasks.unshift(data[0]); // Add to beginning of array
            renderTasks();
        } else {
            // Backup fetch if no data returned
            fetchTasks();
        }
    });

    // Setup Filter Listeners
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.getAttribute('data-filter');
            renderTasks();
        });
    });
});

// --- Data Fetching ---
async function fetchTasks() {
    showLoading();

    let { data, error } = await supabase
        .from('tasks')
        .select('*')
        .order('created_at', { ascending: false });

    hideLoading();

    if (error) {
        console.error("Error fetching tasks:", error);
        taskListEl.innerHTML = `
            <div class="empty-state" style="color: #ef4444; border-color: rgba(239, 68, 68, 0.3);">
                <i class="fa-solid fa-triangle-exclamation" style="color: #ef4444;"></i>
                <h3>Database Connection Failed</h3>
                <p>Ensure your Supabase project is active and the 'tasks' table exists.</p>
            </div>
        `;
        return;
    }

    tasks = data || [];
    renderTasks();
}

// --- Status Toggling ---
async function toggleTaskStatus(id, currentStatus) {
    // Optimistic update locally
    const taskIndex = tasks.findIndex(t => t.id === id);
    if (taskIndex > -1) {
        tasks[taskIndex].is_completed = !currentStatus;
        renderTasks(); // Re-render immediately

        // Push update to Supabase
        const { error } = await supabase
            .from('tasks')
            .update({ is_completed: !currentStatus })
            .eq('id', id);

        if (error) {
            console.error("Error updating status:", error);
            // Revert on failure
            tasks[taskIndex].is_completed = currentStatus;
            renderTasks();
            alert("Failed to update task status.");
        }
    }
}

// --- Deleting Task ---
async function deleteTask(id) {
    if (!confirm("Are you sure you want to delete this task?")) return;

    // Optimistic delete locally
    const originalTasks = [...tasks];
    tasks = tasks.filter(t => t.id !== id);
    renderTasks();

    const { error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id);

    if (error) {
        console.error("Error deleting task:", error);
        tasks = originalTasks; // Revert
        renderTasks();
        alert("Failed to delete task.");
    }
}

// --- UI Rendering ---
function renderTasks() {
    taskListEl.innerHTML = '';

    // Filter tasks
    let filteredTasks = tasks;
    if (currentFilter === 'pending') {
        filteredTasks = tasks.filter(t => !t.is_completed);
    } else if (currentFilter === 'completed') {
        filteredTasks = tasks.filter(t => t.is_completed);
    }

    // Update Counter
    tasksCountEl.textContent = filteredTasks.length;

    if (filteredTasks.length === 0) {
        const msg = currentFilter === 'all' ? "You have no tasks yet." : `No ${currentFilter} tasks.`;
        taskListEl.innerHTML = `
            <div class="empty-state animate-in">
                <i class="fa-solid fa-clipboard-check"></i>
                <h3>All caught up!</h3>
                <p>${msg}</p>
            </div>
        `;
        return;
    }

    filteredTasks.forEach((task, index) => {
        const priorityClass = `priority-${task.priority}`;
        const isCompletedClass = task.is_completed ? 'completed-task' : '';
        const delay = Math.min(index * 0.05, 0.5); // Staggered animation delay

        const el = document.createElement('div');
        el.className = `task-card ${isCompletedClass}`;
        el.style.animationDelay = `${delay}s`;

        const dateStr = new Date(task.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

        el.innerHTML = `
            <div class="task-main">
                <label class="checkbox-container">
                    <input type="checkbox" onchange="toggleTaskStatus('${task.id}', ${task.is_completed})" ${task.is_completed ? 'checked' : ''}>
                    <span class="checkmark"></span>
                </label>
                <div class="task-info">
                    <div class="task-title">${escapeHTML(task.title)}</div>
                    <div class="task-meta">
                        <span class="priority-badge ${priorityClass}">${task.priority}</span>
                        <span><i class="fa-regular fa-calendar" style="margin-right: 4px;"></i>${dateStr}</span>
                    </div>
                </div>
            </div>
            <div class="task-actions">
                <button class="icon-btn btn-delete" onclick="deleteTask('${task.id}')" aria-label="Delete">
                    <i class="fa-regular fa-trash-can"></i>
                </button>
            </div>
        `;

        taskListEl.appendChild(el);
    });
}

function showLoading() {
    loadingSpinner.classList.remove('hidden');
    taskListEl.innerHTML = '';
}

function hideLoading() {
    loadingSpinner.classList.add('hidden');
}

// Basic XSS protection
function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g,
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}
