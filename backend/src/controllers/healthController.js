export function getHealth(_req, res) {
  res.status(200).json({
    success: true,
    message: 'TCE Exam Portal API is running',
  });
}
