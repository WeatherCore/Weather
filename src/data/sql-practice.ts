// src/data/sql-practice.ts
// SQL 练习室的站内题库：覆盖 CSDN 已镜像的 SQL 50 系列题目。
// 题目文字来自 CSDN 镜像文章的「需求」段；样例数据、建表 SQL 与参考查询为 SQLite 兼容版本。
// 结果由浏览器内的 sql.js 校验。MySQL 专属（如 GROUP_CONCAT 的 ORDER BY、DELETE JOIN）先标为只读题解。
export type SqlCategory = 'joins' | 'aggregation' | 'advanced' | 'subqueries' | 'string';
export type SqlDifficulty = 'easy' | 'medium' | 'hard';
export type SqlMode = 'run' | 'readonly';

export interface SqlPracticeColumn {
  name: string;
  type: string;
}

export interface SqlPracticeTable {
  name: string;
  columns: SqlPracticeColumn[];
  primaryKey?: string[];
  rows: Array<Array<string | number | null>>;
}

export interface SqlExercise {
  slug: string;
  /** LeetCode SQL 50 学习计划中的序号；用于排序与系列进度。 */
  planOrder: number;
  title: string;
  articleId: string;
  category: SqlCategory;
  difficulty: SqlDifficulty;
  mode: SqlMode;
  prompt: string;
  hint: string;
  tables: SqlPracticeTable[];
  referenceSql?: string;
  readonlyReason?: string;
  sourceNote?: string;
}

export const sql50PlanTotal = 50;
export const sql50PlanUrl = 'https://leetcode.com/studyplan/top-sql-50/';

export const sqlCategoryLabels: Record<SqlCategory, string> = {
  joins: 'Joins / 连接',
  aggregation: 'Aggregate / 聚合',
  advanced: 'Advanced Select / 高级查询',
  subqueries: 'Subquery / 子查询',
  string: 'String & Regex / 字符串',
};

export const sqlDifficultyLabels: Record<SqlDifficulty, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

function sqlLiteral(value: string | number | null): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** 由表结构和样例行生成 SETUP SQL（CREATE TABLE + INSERT）。 */
export function buildSetupSql(exercise: SqlExercise): string {
  return exercise.tables
    .map((table) => {
      const defs = table.columns.map((c) => `${c.name} ${c.type}`).join(', ');
      const pk = table.primaryKey?.length ? `, PRIMARY KEY (${table.primaryKey.join(', ')})` : '';
      const lines = [`CREATE TABLE ${table.name} (${defs}${pk});`];
      if (table.rows.length) {
        const cols = table.columns.map((c) => c.name).join(', ');
        const values = table.rows.map((row) => `  (${row.map(sqlLiteral).join(', ')})`).join(',\n');
        lines.push(`INSERT INTO ${table.name} (${cols}) VALUES\n${values};`);
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

export const sqlExercises: SqlExercise[] = [
  {
    slug: '1661',
    planOrder: 10,
    title: '1661. 每台机器的进程平均运行时间',
    articleId: '162514082',
    category: 'joins',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      '工厂网站有几台机器，每台机器上运行着相同数量的进程。请计算每台机器完成一个进程任务的平均耗时。一个进程任务的时间 = 该进程的 end 时间戳 − start 时间戳；机器平均耗时 = 该机器所有进程任务的总耗时 ÷ 机器上的总进程数量。返回 machine_id 和 processing_time（四舍五入保留 3 位小数），任意顺序。',
    hint:
      'SQLite 没有 MySQL 的 IF()，可以用 CASE WHEN；也可以先按 machine_id、process_id 算出每个进程的时长再求平均。',
    tables: [
      {
        name: 'Activity',
        columns: [
          { name: 'machine_id', type: 'INT' },
          { name: 'process_id', type: 'INT' },
          { name: 'activity_type', type: 'TEXT' },
          { name: 'timestamp', type: 'REAL' },
        ],
        primaryKey: ['machine_id', 'process_id', 'activity_type'],
        rows: [
          [0, 0, 'start', 0.712],
          [0, 0, 'end', 1.52],
          [0, 1, 'start', 3.14],
          [0, 1, 'end', 4.12],
          [1, 0, 'start', 0.55],
          [1, 0, 'end', 1.55],
          [1, 1, 'start', 0.43],
          [1, 1, 'end', 1.42],
          [2, 0, 'start', 4.11],
          [2, 0, 'end', 4.512],
          [2, 1, 'start', 2.5],
          [2, 1, 'end', 5.0],
        ],
      },
    ],
    referenceSql: `SELECT
  machine_id,
  ROUND(AVG(end_ts - start_ts), 3) AS processing_time
FROM (
  SELECT
    machine_id,
    MAX(CASE WHEN activity_type = 'start' THEN timestamp END) AS start_ts,
    MAX(CASE WHEN activity_type = 'end' THEN timestamp END) AS end_ts
  FROM Activity
  GROUP BY machine_id, process_id
) AS per_process
GROUP BY machine_id
ORDER BY machine_id;`,
  },
  {
    slug: '1280',
    planOrder: 12,
    title: '1280. 学生们参加各科测试的次数',
    articleId: '162516642',
    category: 'joins',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      '查询每个学生在每一门科目上的测试次数（没有参加考试的学生和科目也要显示，次数为 0）。返回 student_id、student_name、subject_name、attended_exams，结果按 student_id、subject_name 排序。',
    hint:
      '先用 Students × Subjects 的交叉连接补齐“所有学生 × 所有科目”，再 LEFT JOIN Examinations；没有考试记录时 COUNT(e.subject_name) 会是 0。',
    tables: [
      {
        name: 'Students',
        columns: [
          { name: 'student_id', type: 'INT' },
          { name: 'student_name', type: 'TEXT' },
        ],
        primaryKey: ['student_id'],
        rows: [
          [1, 'Alice'],
          [2, 'Bob'],
          [13, 'John'],
          [6, 'Alex'],
        ],
      },
      {
        name: 'Subjects',
        columns: [{ name: 'subject_name', type: 'TEXT' }],
        primaryKey: ['subject_name'],
        rows: [['Math'], ['Physics'], ['Programming']],
      },
      {
        name: 'Examinations',
        columns: [
          { name: 'student_id', type: 'INT' },
          { name: 'subject_name', type: 'TEXT' },
        ],
        rows: [
          [1, 'Math'],
          [1, 'Physics'],
          [1, 'Programming'],
          [2, 'Math'],
          [13, 'Math'],
          [13, 'Physics'],
          [13, 'Programming'],
        ],
      },
    ],
    referenceSql: `SELECT
  s.student_id,
  s.student_name,
  sub.subject_name,
  COUNT(e.subject_name) AS attended_exams
FROM Students AS s
CROSS JOIN Subjects AS sub
LEFT JOIN Examinations AS e
  ON s.student_id = e.student_id
 AND sub.subject_name = e.subject_name
GROUP BY s.student_id, s.student_name, sub.subject_name
ORDER BY s.student_id, sub.subject_name;`,
  },
  {
    slug: '570',
    planOrder: 13,
    title: '570. 至少有5名直接下属的经理',
    articleId: '162613198',
    category: 'joins',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      'Employee 表记录了员工、部门以及经理的 id（managerId 指向该经理的 id）。请找出至少有 5 名直接下属的经理，返回经理姓名（name），任意顺序。',
    hint:
      '按 managerId 分组并 HAVING COUNT(*) >= 5，再拿这些 id 去 Employee 里取经理本人的 name；不要直接把被管理的员工姓名返回。',
    tables: [
      {
        name: 'Employee',
        columns: [
          { name: 'id', type: 'INT' },
          { name: 'name', type: 'TEXT' },
          { name: 'department', type: 'TEXT' },
          { name: 'managerId', type: 'INT' },
        ],
        primaryKey: ['id'],
        rows: [
          [101, 'John', 'A', null],
          [102, 'Dan', 'A', 101],
          [103, 'James', 'A', 101],
          [104, 'Amy', 'A', 101],
          [105, 'Anne', 'A', 101],
          [106, 'Ron', 'B', 101],
        ],
      },
    ],
    referenceSql: `SELECT name
FROM Employee
WHERE id IN (
  SELECT managerId
  FROM Employee
  GROUP BY managerId
  HAVING COUNT(*) >= 5
);`,
  },
  {
    slug: '1251',
    planOrder: 16,
    title: '1251. 平均售价',
    articleId: '162588780',
    category: 'aggregation',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      'Prices 记录每个产品在各时间段的价格，UnitsSold 记录销售日期和数量。请找出每种产品的平均售价（average_price），四舍五入保留两位小数；如果产品没有任何售出，平均售价按 0 返回。无顺序要求。',
    hint:
      '先按产品开区间（purchase_date BETWEEN start_date AND end_date）连接两张表，再算 SUM(price × units) / SUM(units)。SQLite 整数相除会截断，记得乘 1.0 或 CAST；无销量时用 COALESCE 回到 0。',
    tables: [
      {
        name: 'Prices',
        columns: [
          { name: 'product_id', type: 'INT' },
          { name: 'start_date', type: 'TEXT' },
          { name: 'end_date', type: 'TEXT' },
          { name: 'price', type: 'INT' },
        ],
        rows: [
          [1, '2019-02-17', '2019-02-28', 5],
          [1, '2019-03-01', '2019-03-22', 20],
          [2, '2019-02-01', '2019-02-20', 15],
          [2, '2019-02-21', '2019-03-31', 30],
        ],
      },
      {
        name: 'UnitsSold',
        columns: [
          { name: 'product_id', type: 'INT' },
          { name: 'purchase_date', type: 'TEXT' },
          { name: 'units', type: 'INT' },
        ],
        rows: [
          [1, '2019-02-25', 100],
          [1, '2019-03-01', 15],
          [2, '2019-02-10', 200],
          [2, '2019-03-22', 30],
        ],
      },
    ],
    referenceSql: `SELECT
  p.product_id,
  ROUND(COALESCE(SUM(p.price * u.units) * 1.0 / SUM(u.units), 0), 2) AS average_price
FROM Prices AS p
LEFT JOIN UnitsSold AS u
  ON p.product_id = u.product_id
 AND u.purchase_date BETWEEN p.start_date AND p.end_date
GROUP BY p.product_id
ORDER BY p.product_id;`,
  },
  {
    slug: '1211',
    planOrder: 19,
    title: '1211. 查询结果的质量和占比',
    articleId: '162612407',
    category: 'aggregation',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      'quality = 各查询结果的「评分 / 位置」比率的平均值；poor_query_percentage = 评分小于 3 的查询结果占全部结果的百分比。请按 query_name 分组，返回 query_name、quality、poor_query_percentage，两个数值都四舍五入到两位小数，任意顺序。',
    hint:
      'SQLite 的整数相除会截断，写 AVG(rating * 1.0 / position) 或 CAST；劣质占比用 CASE WHEN rating < 3 THEN 1.0 ELSE 0 END 再乘 100 / COUNT(*)。',
    tables: [
      {
        name: 'Queries',
        columns: [
          { name: 'query_name', type: 'TEXT' },
          { name: 'result', type: 'TEXT' },
          { name: 'position', type: 'INT' },
          { name: 'rating', type: 'INT' },
        ],
        rows: [
          ['Dog', 'Golden Retriever', 1, 5],
          ['Dog', 'German Shepherd', 2, 5],
          ['Dog', 'Mule', 200, 1],
          ['Cat', 'Shirazi', 5, 2],
          ['Cat', 'Siamese', 3, 3],
          ['Cat', 'Sphynx', 7, 4],
        ],
      },
    ],
    referenceSql: `SELECT
  query_name,
  ROUND(AVG(rating * 1.0 / position), 2) AS quality,
  ROUND(SUM(CASE WHEN rating < 3 THEN 1.0 ELSE 0 END) * 100 / COUNT(*), 2) AS poor_query_percentage
FROM Queries
GROUP BY query_name
ORDER BY query_name;`,
  },
  {
    slug: '1193',
    planOrder: 20,
    title: '1193. 每月交易 I',
    articleId: '162637089',
    category: 'aggregation',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      'Transactions 记录每笔交易的月份（trans_date）、国家、状态（approved / declined 等）、金额。请查询每个月、每个国家的交易数、已批准交易数、交易总金额、已批准交易总金额。返回 month、country、trans_count、approved_count、trans_total_amount、approved_total_amount，任意顺序。',
    hint:
      'SQLite 可以用 strftime("%Y-%m", trans_date) 得到月份；用 CASE WHEN state = "approved" 分别计算数量和金额。注意把日期转成月份后 group by。',
    tables: [
      {
        name: 'Transactions',
        columns: [
          { name: 'id', type: 'INT' },
          { name: 'country', type: 'TEXT' },
          { name: 'state', type: 'TEXT' },
          { name: 'amount', type: 'INT' },
          { name: 'trans_date', type: 'TEXT' },
        ],
        primaryKey: ['id'],
        rows: [
          [121, 'US', 'approved', 1000, '2018-12-18'],
          [122, 'US', 'declined', 2000, '2018-12-19'],
          [123, 'US', 'approved', 2000, '2019-01-01'],
          [124, 'DE', 'approved', 2000, '2019-01-07'],
        ],
      },
    ],
    referenceSql: `SELECT
  strftime('%Y-%m', trans_date) AS month,
  country,
  COUNT(*) AS trans_count,
  SUM(CASE WHEN state = 'approved' THEN 1 ELSE 0 END) AS approved_count,
  SUM(amount) AS trans_total_amount,
  SUM(CASE WHEN state = 'approved' THEN amount ELSE 0 END) AS approved_total_amount
FROM Transactions
GROUP BY month, country
ORDER BY month, country;`,
  },
  {
    slug: '1789',
    planOrder: 31,
    title: '1789. 员工的直属部门',
    articleId: '162672107',
    category: 'advanced',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      '一个员工可以属于多个部门：primary_flag = "Y" 表示该部门是其直属部门；如果员工只属于一个部门，则即使标记为 "N"，这个部门也是直属部门。请返回每个员工的直属部门 employee_id、department_id，任意顺序。',
    hint:
      '拆成两种情况再 UNION：primary_flag = "Y" 的直接取；只出现在一个部门里的员工取唯一的 department_id。',
    tables: [
      {
        name: 'Employee',
        columns: [
          { name: 'employee_id', type: 'INT' },
          { name: 'department_id', type: 'INT' },
          { name: 'primary_flag', type: 'TEXT' },
        ],
        primaryKey: ['employee_id', 'department_id'],
        rows: [
          [1, 1, 'N'],
          [2, 1, 'Y'],
          [2, 2, 'N'],
          [3, 3, 'N'],
          [4, 2, 'N'],
          [4, 3, 'Y'],
          [4, 4, 'N'],
        ],
      },
    ],
    referenceSql: `SELECT employee_id, department_id
FROM Employee
WHERE primary_flag = 'Y'
UNION
SELECT employee_id, department_id
FROM Employee
GROUP BY employee_id
HAVING COUNT(*) = 1;`,
  },
  {
    slug: '1164',
    planOrder: 34,
    title: '1164. 指定日期的产品价格',
    articleId: '162790925',
    category: 'advanced',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      '一开始所有产品的价格都是 10。Products 记录每个产品在 change_date 调价后的新价格。请找出 2019-08-16 当天所有产品的价格，返回 product_id、price，任意顺序。',
    hint:
      '对每个产品取 change_date <= "2019-08-16" 的最新一条记录；如果没有，则价格是 10。注意输出要包含所有产品，包括从未在 2019-08-16 前调过价的产品。',
    tables: [
      {
        name: 'Products',
        columns: [
          { name: 'product_id', type: 'INT' },
          { name: 'new_price', type: 'INT' },
          { name: 'change_date', type: 'TEXT' },
        ],
        primaryKey: ['product_id', 'change_date'],
        rows: [
          [1, 20, '2019-08-14'],
          [2, 50, '2019-08-14'],
          [1, 30, '2019-08-15'],
          [1, 35, '2019-08-16'],
          [2, 65, '2019-08-17'],
          [3, 20, '2019-08-18'],
        ],
      },
    ],
    referenceSql: `SELECT
  p.product_id,
  COALESCE(
    (
      SELECT pr.new_price
      FROM Products AS pr
      WHERE pr.product_id = p.product_id
        AND pr.change_date <= '2019-08-16'
      ORDER BY pr.change_date DESC
      LIMIT 1
    ),
    10
  ) AS price
FROM (SELECT DISTINCT product_id FROM Products) AS p
ORDER BY p.product_id;`,
  },
  {
    slug: '1204',
    planOrder: 35,
    title: '1204. 最后一个能进入巴士的人',
    articleId: '162791717',
    category: 'advanced',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      '巴士最多载重 1000 千克，乘客按 Queue 的 turn 顺序依次上车。请找出最后一个能上车且总重量不超过 1000 的乘客，返回 person_name。题目保证第一位乘客不会超重。',
    hint:
      '按 turn 排序做累加和（SUM(weight) OVER (ORDER BY turn)），再筛 total_weight <= 1000 的最后一条。',
    tables: [
      {
        name: 'Queue',
        columns: [
          { name: 'person_id', type: 'INT' },
          { name: 'person_name', type: 'TEXT' },
          { name: 'weight', type: 'INT' },
          { name: 'turn', type: 'INT' },
        ],
        primaryKey: ['person_id'],
        rows: [
          [5, 'Alice', 250, 1],
          [4, 'Bob', 175, 5],
          [3, 'Alex', 350, 2],
          [6, 'John Cena', 400, 3],
          [1, 'Winston', 500, 6],
          [2, 'Marie', 200, 4],
        ],
      },
    ],
    referenceSql: `SELECT person_name
FROM (
  SELECT
    person_name,
    SUM(weight) OVER (ORDER BY turn) AS total_weight
  FROM Queue
)
WHERE total_weight <= 1000
ORDER BY total_weight DESC
LIMIT 1;`,
  },
  {
    slug: '1321',
    planOrder: 40,
    title: '1321. 餐馆营业额变化增长',
    articleId: '162840471',
    category: 'subqueries',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      'Customer 记录每天的顾客消费（同一天可能有多个顾客）。以 7 天（当天 + 前 6 天）为一个时间窗口，计算每天的营业额 amount 和平均营业额 average_amount。返回从第 7 天开始的 visited_on、amount、average_amount；average_amount 四舍五入到两位小数，按 visited_on 升序。',
    hint:
      '先把同一天的多笔消费合并成每日总额，再用窗口函数 SUM/AVG OVER (ORDER BY visited_on ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)；只保留恰好有 7 天数据的行。',
    tables: [
      {
        name: 'Customer',
        columns: [
          { name: 'customer_id', type: 'INT' },
          { name: 'name', type: 'TEXT' },
          { name: 'visited_on', type: 'TEXT' },
          { name: 'amount', type: 'INT' },
        ],
        primaryKey: ['customer_id', 'visited_on'],
        rows: [
          [1, 'Jhon', '2019-01-01', 100],
          [2, 'Daniel', '2019-01-02', 110],
          [3, 'Jade', '2019-01-03', 120],
          [4, 'Khaled', '2019-01-04', 130],
          [5, 'Winston', '2019-01-05', 110],
          [6, 'Elvis', '2019-01-06', 140],
          [7, 'Anna', '2019-01-07', 150],
          [8, 'Maria', '2019-01-08', 80],
          [9, 'Jaze', '2019-01-09', 110],
          [1, 'Jhon', '2019-01-10', 130],
          [3, 'Jade', '2019-01-10', 150],
        ],
      },
    ],
    referenceSql: `WITH daily AS (
  SELECT visited_on, SUM(amount) AS amount
  FROM Customer
  GROUP BY visited_on
),
rolling AS (
  SELECT
    visited_on,
    SUM(amount) OVER (
      ORDER BY visited_on
      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ) AS amount,
    AVG(amount) OVER (
      ORDER BY visited_on
      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ) AS average_amount,
    COUNT(*) OVER (
      ORDER BY visited_on
      ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
    ) AS days
  FROM daily
)
SELECT
  visited_on,
  amount,
  ROUND(average_amount, 2) AS average_amount
FROM rolling
WHERE days = 7
ORDER BY visited_on;`,
  },
  {
    slug: '585',
    planOrder: 42,
    title: '585. 2016年的投资',
    articleId: '162845772',
    category: 'subqueries',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      '2016 年，请报告所有满足下面两个条件的投保人的投保金额之和 tiv_2016：1）他在 2015 年的投保额 tiv_2015 至少与另一个投保人相同；2）他所在的城市（lat, lon）与其他投保人都不同。tiv_2016 四舍五入保留两位小数。',
    hint:
      '两个条件都是针对整张 Insurance 表判断的；可以先把满足条件的 tiv_2015 与唯一经纬度组合筛出来，再对 tiv_2016 求和。',
    tables: [
      {
        name: 'Insurance',
        columns: [
          { name: 'pid', type: 'INT' },
          { name: 'tiv_2015', type: 'REAL' },
          { name: 'tiv_2016', type: 'REAL' },
          { name: 'lat', type: 'REAL' },
          { name: 'lon', type: 'REAL' },
        ],
        primaryKey: ['pid'],
        rows: [
          [1, 10, 5, 10, 10],
          [2, 20, 20, 20, 20],
          [3, 10, 30, 20, 20],
          [4, 10, 40, 40, 40],
        ],
      },
    ],
    referenceSql: `WITH shared_2015 AS (
  SELECT tiv_2015
  FROM Insurance
  GROUP BY tiv_2015
  HAVING COUNT(*) > 1
),
unique_city AS (
  SELECT lat, lon
  FROM Insurance
  GROUP BY lat, lon
  HAVING COUNT(*) = 1
)
SELECT ROUND(SUM(tiv_2016), 2) AS tiv_2016
FROM Insurance
WHERE tiv_2015 IN (SELECT tiv_2015 FROM shared_2015)
  AND (lat, lon) IN (SELECT lat, lon FROM unique_city);`,
  },
  {
    slug: '185',
    planOrder: 43,
    title: '185. 部门工资前三高的所有员工',
    articleId: '162850869',
    category: 'subqueries',
    difficulty: 'hard',
    mode: 'run',
    prompt:
      'Employee 和 Department 两张表记录员工与部门。请找出每个部门工资前三高的所有员工：同一工资并列计数（如果该部门有相同的高工资，允许同一工资出现多个员工）。返回 Department、Employee、Salary，任意顺序。',
    hint:
      '可以在相关子查询里统计“同部门中严格高于当前员工工资的不同薪资数”，小于 3 即进入前三；也可以用 DENSE_RANK()。别名要按题目要求：Department、Employee、Salary。',
    tables: [
      {
        name: 'Department',
        columns: [
          { name: 'id', type: 'INT' },
          { name: 'name', type: 'TEXT' },
        ],
        primaryKey: ['id'],
        rows: [
          [1, 'IT'],
          [2, 'Sales'],
        ],
      },
      {
        name: 'Employee',
        columns: [
          { name: 'id', type: 'INT' },
          { name: 'name', type: 'TEXT' },
          { name: 'salary', type: 'INT' },
          { name: 'departmentId', type: 'INT' },
        ],
        primaryKey: ['id'],
        rows: [
          [1, 'Joe', 85000, 1],
          [2, 'Henry', 80000, 2],
          [3, 'Sam', 60000, 2],
          [4, 'Max', 90000, 1],
          [5, 'Janet', 69000, 1],
          [6, 'Randy', 85000, 1],
          [7, 'Will', 70000, 1],
        ],
      },
    ],
    referenceSql: `SELECT
  d.name AS Department,
  e.name AS Employee,
  e.salary AS Salary
FROM Employee AS e
JOIN Department AS d ON e.departmentId = d.id
WHERE (
  SELECT COUNT(DISTINCT e2.salary)
  FROM Employee AS e2
  WHERE e2.departmentId = e.departmentId
    AND e2.salary > e.salary
) < 3
ORDER BY d.name, e.salary DESC;`,
  },
  {
    slug: '1527',
    planOrder: 45,
    title: '1527. 患某种疾病的患者',
    articleId: '162879499',
    category: 'string',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      'Patients 表中 conditions 是以空格分隔的疾病代码。请查询患有 I 类糖尿病（代码包含前缀 DIAB1）的患者的 patient_id、patient_name、conditions，任意顺序。',
    hint:
      '“包含前缀”在这里指 DIAB1 作为独立疾病代码出现：可以在字符串开头或空格之后。SQLite 没有内置 REGEXP，但练习室给它注册了 REGEXP 函数；也可以写 conditions LIKE "DIAB1%" OR conditions LIKE "% DIAB1%"。',
    tables: [
      {
        name: 'Patients',
        columns: [
          { name: 'patient_id', type: 'INT' },
          { name: 'patient_name', type: 'TEXT' },
          { name: 'conditions', type: 'TEXT' },
        ],
        primaryKey: ['patient_id'],
        rows: [
          [1, 'Daniel', 'YFEV COUGH'],
          [2, 'Alice', ''],
          [3, 'Bob', 'DIAB100 MYOP'],
          [4, 'George', 'ACNE DIAB100'],
          [5, 'Alain', 'DIAB201'],
        ],
      },
    ],
    referenceSql: `SELECT patient_id, patient_name, conditions
FROM Patients
WHERE conditions REGEXP '(^| )DIAB1';`,
  },
  {
    slug: '196',
    planOrder: 46,
    title: '196. 删除重复的电子邮箱',
    articleId: '162879893',
    category: 'string',
    difficulty: 'easy',
    mode: 'readonly',
    prompt:
      '编写解决方案删除 Person 表中所有重复的电子邮件，只保留具有最小 id 的那一封。注意：这题要求写 DELETE 语句，而不是 SELECT；运行后显示 Person 表的最终内容。',
    hint:
      '站内练习室目前只判 SELECT；完整解法请读 CSDN 题解。SQLite 中也可以写 DELETE FROM Person WHERE id NOT IN (SELECT MIN(id) FROM Person GROUP BY email)。',
    tables: [
      {
        name: 'Person',
        columns: [
          { name: 'id', type: 'INT' },
          { name: 'email', type: 'TEXT' },
        ],
        primaryKey: ['id'],
        rows: [
          [1, 'john@example.com'],
          [2, 'bob@example.com'],
          [3, 'john@example.com'],
        ],
      },
    ],
    readonlyReason: '需要执行 DELETE；站内引擎只运行 SELECT 并比较结果表，先作为只读题解。',
  },
  {
    slug: '176',
    planOrder: 47,
    title: '176. 第二高的薪水',
    articleId: '162880222',
    category: 'subqueries',
    difficulty: 'medium',
    mode: 'run',
    prompt:
      '查询 Employee 表中第二高的不同薪水，返回 SecondHighestSalary。如果不存在第二高的薪水，结果应该返回 null（一行一列）。',
    hint:
      'salary 要去重；SQLite 支持 LIMIT 1 OFFSET 1，可以直接写在标量子查询里并在没有行时返回 NULL。',
    tables: [
      {
        name: 'Employee',
        columns: [
          { name: 'id', type: 'INT' },
          { name: 'salary', type: 'INT' },
        ],
        primaryKey: ['id'],
        rows: [
          [1, 100],
          [2, 200],
          [3, 300],
        ],
      },
    ],
    referenceSql: `SELECT (
  SELECT DISTINCT salary
  FROM Employee
  ORDER BY salary DESC
  LIMIT 1 OFFSET 1
) AS SecondHighestSalary;`,
    sourceNote: 'CSDN 原文标题误写为「1661. 每台机器」，正文实际是 176 题；题库按正文内容校正。',
  },
  {
    slug: '1484',
    planOrder: 48,
    title: '1484. 按日期分组销售产品',
    articleId: '162882908',
    category: 'string',
    difficulty: 'easy',
    mode: 'readonly',
    prompt:
      '找出每个日期、销售的不同产品数量及产品名称（按词典序排列、用逗号连接）；返回 sell_date、num_sold、products，按 sell_date 排序。',
    hint:
      'CSDN 的 MySQL 解法使用 GROUP_CONCAT(DISTINCT product ORDER BY product SEPARATOR ",")；SQLite 的 group_concat 不支持 ORDER BY/SEPARATOR 语法，先作为只读题解。',
    tables: [
      {
        name: 'Activities',
        columns: [
          { name: 'sell_date', type: 'TEXT' },
          { name: 'product', type: 'TEXT' },
        ],
        rows: [
          ['2020-05-30', 'Headphone'],
          ['2020-06-01', 'Pencil'],
          ['2020-06-02', 'Mask'],
          ['2020-05-30', 'Basketball'],
          ['2020-06-01', 'Bible'],
          ['2020-06-02', 'Mask'],
          ['2020-05-30', 'T-Shirt'],
        ],
      },
    ],
    readonlyReason: '这道题的 MySQL 聚合写法与 SQLite 差异较大（GROUP_CONCAT 的 ORDER BY / SEPARATOR），先作为只读题解。',
  },
  {
    slug: '1327',
    planOrder: 49,
    title: '1327. 列出指定时间段内所有的下单产品',
    articleId: '162883328',
    category: 'aggregation',
    difficulty: 'easy',
    mode: 'run',
    prompt:
      'Products 记录产品，Orders 记录订单日期和数量。请获取在 2020 年 2 月份下单数量不少于 100 的产品的名称和总数量，返回 product_name、unit，顺序不限。',
    hint:
      '用 strftime("%Y-%m", order_date) = "2020-02" 筛选月份，再按产品汇总 unit 并 HAVING SUM(unit) >= 100；只返回产品名和总数量。',
    tables: [
      {
        name: 'Products',
        columns: [
          { name: 'product_id', type: 'INT' },
          { name: 'product_name', type: 'TEXT' },
          { name: 'product_category', type: 'TEXT' },
        ],
        primaryKey: ['product_id'],
        rows: [
          [1, 'Leetcode Solutions', 'Book'],
          [2, 'Jewels of Stringology', 'Book'],
          [3, 'HP', 'Laptop'],
          [4, 'Lenovo', 'Laptop'],
          [5, 'Leetcode Kit', 'T-shirt'],
        ],
      },
      {
        name: 'Orders',
        columns: [
          { name: 'product_id', type: 'INT' },
          { name: 'order_date', type: 'TEXT' },
          { name: 'unit', type: 'INT' },
        ],
        rows: [
          [1, '2020-02-05', 60],
          [1, '2020-02-10', 70],
          [2, '2020-01-18', 30],
          [2, '2020-02-11', 80],
          [3, '2020-02-17', 2],
          [3, '2020-02-24', 3],
          [4, '2020-03-01', 20],
          [4, '2020-03-04', 30],
          [5, '2020-02-25', 50],
          [5, '2020-02-27', 50],
          [5, '2020-03-01', 50],
        ],
      },
    ],
    referenceSql: `SELECT
  p.product_name,
  SUM(o.unit) AS unit
FROM Products AS p
JOIN Orders AS o ON p.product_id = o.product_id
WHERE strftime('%Y-%m', o.order_date) = '2020-02'
GROUP BY p.product_id, p.product_name
HAVING SUM(o.unit) >= 100
ORDER BY p.product_name;`,
  },
];
